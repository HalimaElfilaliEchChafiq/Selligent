/**
 * WhatsAppChannelHandler — full ChannelHandler implementation for Meta Cloud API.
 *
 * Replaces the placeholder in future/future-channels.placeholder.ts.
 *
 * Inbound:  Parse Meta webhook payload (entry[].changes[].value.messages[])
 * Outbound: Send via WhatsAppService (text or template based on 24h window)
 * Verify:   X-Hub-Signature-256 HMAC-SHA256
 */
import { Injectable, Logger } from '@nestjs/common';

import type {
  ChannelHandler,
  InboundMessage,
  OutboundMessage,
  InboundAttachment,
} from '../interfaces/channel-handler.interface';
import { ChannelType } from '../interfaces/channel-handler.interface';
import { WhatsAppService } from './whatsapp.service';

// ─── Meta Webhook Payload Types ───────────────────────────────────────────────

interface MetaWebhookPayload {
  object: string;
  entry?: MetaEntry[];
}

interface MetaEntry {
  id: string;
  changes?: MetaChange[];
}

interface MetaChange {
  value: MetaChangeValue;
  field: string;
}

interface MetaChangeValue {
  messaging_product: string;
  metadata?: { display_phone_number: string; phone_number_id: string };
  contacts?: Array<{ profile: { name: string }; wa_id: string }>;
  messages?: MetaMessage[];
  statuses?: MetaStatus[];
}

interface MetaMessage {
  id: string;
  from: string;
  timestamp: string;
  type: string;
  text?: { body: string };
  image?: { id: string; mime_type: string; sha256: string; caption?: string };
  document?: {
    id: string;
    mime_type: string;
    sha256: string;
    filename: string;
    caption?: string;
  };
  audio?: { id: string; mime_type: string };
  video?: { id: string; mime_type: string };
  location?: { latitude: number; longitude: number; name?: string };
  contacts?: unknown[];
  interactive?: {
    type: string;
    button_reply?: { id: string; title: string };
    list_reply?: { id: string; title: string };
  };
  button?: { text: string; payload: string };
  reaction?: { message_id: string; emoji: string };
}

interface MetaStatus {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestamp: string;
  recipient_id: string;
  errors?: Array<{ code: number; title: string }>;
}

@Injectable()
export class WhatsAppChannelHandler implements ChannelHandler {
  readonly channelType = ChannelType.WHATSAPP;
  private readonly logger = new Logger(WhatsAppChannelHandler.name);

  constructor(private readonly whatsappService: WhatsAppService) {}

  // ─── Inbound Parsing ───────────────────────────────────────────────────────

  async parseInbound(
    rawPayload: Record<string, unknown>,
    _headers: Record<string, string>,
  ): Promise<InboundMessage | null> {
    const payload = rawPayload as unknown as MetaWebhookPayload;

    // Only process whatsapp_business_account objects
    if (payload.object !== 'whatsapp_business_account') {
      return null;
    }

    // Extract the first message from the nested structure
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field !== 'messages') continue;

        const value = change.value;

        // Skip status updates (delivered, read, etc.)
        if (value.statuses && !value.messages) {
          this.logger.debug(
            `Status update received: ${value.statuses.map((s) => s.status).join(', ')}`,
          );
          return null;
        }

        const messages = value.messages ?? [];
        if (messages.length === 0) continue;

        const msg = messages[0];
        const contact = value.contacts?.[0];
        const phoneNumberId = value.metadata?.phone_number_id ?? '';

        // Extract message body based on type
        const body = this.extractMessageBody(msg);
        const attachments = this.extractAttachments(msg);

        const inbound: InboundMessage = {
          channel: ChannelType.WHATSAPP,
          externalMessageId: msg.id,
          from: msg.from,
          fromName: contact?.profile?.name ?? null,
          to: phoneNumberId,
          body,
          subject: null,
          attachments,
          rawPayload: rawPayload,
          sentAt: new Date(parseInt(msg.timestamp, 10) * 1000),
        };

        this.logger.log(
          `Inbound WhatsApp message — from=${msg.from}, type=${msg.type}, id=${msg.id}`,
        );

        // Mark the message as read
        void this.whatsappService.markAsRead(msg.id).catch(() => {});

        return inbound;
      }
    }

    return null;
  }

  // ─── Outbound Sending ──────────────────────────────────────────────────────

  async sendOutbound(message: OutboundMessage): Promise<void> {
    try {
      // Check if within 24h session window
      const inSession = await this.whatsappService.isWithinSessionWindow(
        message.to,
      );

      if (inSession) {
        // Within session — send freeform text
        await this.whatsappService.sendText(message.to, message.body);
      } else {
        // Outside session — need a template
        // Use a generic "follow_up" template with the message body as a variable
        this.logger.warn(
          `Outside 24h window for ${message.to} — attempting template fallback`,
        );
        await this.whatsappService.sendTemplate(
          message.to,
          'follow_up_message',
          'en_US',
          [message.body.substring(0, 1024)], // Template body variable (max 1024 chars)
        );
      }
    } catch (err) {
      this.logger.error(
        `Failed to send WhatsApp to ${message.to}: ${(err as Error).message}`,
      );
      throw err;
    }
  }

  // ─── Webhook Verification ──────────────────────────────────────────────────

  verifyWebhook(rawBody: Buffer, headers: Record<string, string>): boolean {
    const signature =
      headers['x-hub-signature-256'] ?? headers['X-Hub-Signature-256'] ?? '';
    return this.whatsappService.verifySignature(rawBody, signature);
  }

  // ─── Private Helpers ───────────────────────────────────────────────────────

  private extractMessageBody(msg: MetaMessage): string {
    switch (msg.type) {
      case 'text':
        return msg.text?.body ?? '';
      case 'image':
        return msg.image?.caption ?? '[Image received]';
      case 'document':
        return (
          msg.document?.caption ??
          `[Document received: ${msg.document?.filename ?? 'file'}]`
        );
      case 'audio':
        return '[Audio message received]';
      case 'video':
        return '[Video received]';
      case 'location':
        return msg.location
          ? `[Location: ${msg.location.latitude}, ${msg.location.longitude}${msg.location.name ? ` — ${msg.location.name}` : ''}]`
          : '[Location received]';
      case 'interactive':
        return (
          msg.interactive?.button_reply?.title ??
          msg.interactive?.list_reply?.title ??
          '[Interactive response]'
        );
      case 'button':
        return msg.button?.text ?? '[Button response]';
      case 'reaction':
        return msg.reaction?.emoji ?? '[Reaction]';
      default:
        return `[${msg.type} message received]`;
    }
  }

  private extractAttachments(msg: MetaMessage): InboundAttachment[] {
    const attachments: InboundAttachment[] = [];

    if (msg.type === 'image' && msg.image) {
      attachments.push({
        filename: `image_${msg.id}`,
        contentType: msg.image.mime_type,
        size: 0, // Size not provided in webhook — would need media download
      });
    }

    if (msg.type === 'document' && msg.document) {
      attachments.push({
        filename: msg.document.filename,
        contentType: msg.document.mime_type,
        size: 0,
      });
    }

    if (msg.type === 'audio' && msg.audio) {
      attachments.push({
        filename: `audio_${msg.id}`,
        contentType: msg.audio.mime_type,
        size: 0,
      });
    }

    if (msg.type === 'video' && msg.video) {
      attachments.push({
        filename: `video_${msg.id}`,
        contentType: msg.video.mime_type,
        size: 0,
      });
    }

    return attachments;
  }
}
