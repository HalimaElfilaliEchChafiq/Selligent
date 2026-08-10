/**
 * ChannelMessageListener — bridges the channel event bus to the AI service.
 *
 * Flow:
 *  ChannelRouterService emits 'channel.message.received'
 *    → ChannelMessageListener picks it up (@OnEvent, async)
 *      → AiService.processMessage() generates the AI reply
 *        → ChannelRouterService.sendReply() delivers the reply back to the channel
 *
 * This is the glue that closes the inbound ↔ outbound loop for every channel.
 * Each channel handler's sendOutbound() takes care of the channel-specific wire.
 *
 * Error handling:
 *  - AI errors are caught and logged; a static fallback message is sent.
 *  - Delivery errors from sendReply are caught and logged separately.
 *  - Neither error propagates — the event bus must not be disrupted.
 */
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AiService } from '../ai/ai.service';
import {
  CHANNEL_MESSAGE_RECEIVED,
  ChannelMessageReceivedEvent,
  ChannelRouterService,
} from './channel-router.service';
import {
  Conversation,
  ConversationStatus,
} from '../conversations/entities/conversation.entity';
import { Message, MessageRole } from '../conversations/entities/message.entity';

/** Fallback reply when the AI service fails to produce a response */
const AI_ERROR_FALLBACK =
  "I'm sorry, I'm having trouble processing your message right now. " +
  'A member of our team will follow up shortly.';

@Injectable()
export class ChannelMessageListener {
  private readonly logger = new Logger(ChannelMessageListener.name);

  constructor(
    private readonly aiService: AiService,
    private readonly channelRouter: ChannelRouterService,
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,
  ) {}

  // ─── Event handler ──────────────────────────────────────────────────────────

  /**
   * Called asynchronously when any channel delivers an inbound message.
   * Processes the message through the AI pipeline and sends the reply.
   */
  @OnEvent(CHANNEL_MESSAGE_RECEIVED, { async: true })
  async handleChannelMessage(
    event: ChannelMessageReceivedEvent,
  ): Promise<void> {
    const { tenantId, conversationId, channel, from, body, inboundMessage } =
      event;

    this.logger.log(
      `[${channel}] Processing AI response for conversation ${conversationId} from ${from}`,
    );

    // ── Guard: verify conversation state ──────────────────────────────────
    const conversation = await this.conversationRepo.findOne({
      where: { id: conversationId, tenantId },
    });

    if (!conversation) {
      this.logger.warn(
        `Conversation ${conversationId} not found — skipping AI processing`,
      );
      return;
    }

    if (conversation.status !== ConversationStatus.ACTIVE) {
      this.logger.debug(
        `Conversation ${conversationId} is ${conversation.status} — skipping AI processing`,
      );
      return;
    }

    if (!conversation.aiHandled) {
      this.logger.debug(
        `Conversation ${conversationId} is human-handled — AI processing skipped`,
      );
      return;
    }

    // ── Call AI service ────────────────────────────────────────────────────
    let replyText: string;
    try {
      const result = await this.aiService.processMessage({
        tenantId,
        conversationId,
        userMessage: body,
      });
      replyText = result.text.trim() || AI_ERROR_FALLBACK;
    } catch (aiError) {
      this.logger.error(
        `AI processing failed for conversation ${conversationId}: ${String(aiError)}`,
      );
      replyText = AI_ERROR_FALLBACK;
    }

    // ── Persist the AI reply as an assistant message ───────────────────────
    // Note: AiService.processMessage() already persists both user and assistant
    // messages internally. We persist the channel metadata separately here so
    // the outbound reply is traceable back to the channel event.
    try {
      await this.messageRepo.save(
        this.messageRepo.create({
          tenantId,
          conversationId,
          role: MessageRole.ASSISTANT,
          content: replyText,
          metadata: {
            channel,
            replyTo: from,
            externalInboundMessageId: inboundMessage.externalMessageId,
            source: 'channel-listener',
          },
          isHidden: true, // Hidden because AiService already persists the canonical copy
        }),
      );
    } catch (persistError) {
      this.logger.error(
        `Failed to persist channel reply record for conversation ${conversationId}: ${String(persistError)}`,
      );
      // Continue — delivery is more important than the audit record
    }

    // ── Send reply back through the originating channel ────────────────────
    try {
      await this.channelRouter.sendReply(channel, from, replyText, {
        subject: inboundMessage.subject
          ? `Re: ${inboundMessage.subject}`
          : undefined,
        replyToMessageId: inboundMessage.externalMessageId,
      });

      this.logger.log(
        `[${channel}] AI reply sent to ${from} for conversation ${conversationId}`,
      );
    } catch (sendError) {
      this.logger.error(
        `Failed to send AI reply to ${from} via ${channel} for conversation ${conversationId}: ${String(sendError)}`,
      );
    }
  }
}
