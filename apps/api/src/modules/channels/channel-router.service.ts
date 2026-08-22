/**
 * ChannelRouterService — unified message bus for all inbound channels.
 *
 * All channels converge here. For every inbound message:
 *  1. Look up or create a Prospect from the sender identity
 *  2. Look up or create an active Conversation for that prospect + channel
 *  3. Persist the inbound Message to the conversation
 *  4. Emit a 'channel.message.received' event (picked up by AI/gateway)
 *  5. Route AI response back to the source channel via sendReply()
 *
 * Deduplication: tracks externalMessageId in Redis (60s TTL) to prevent
 * processing the same webhook delivery more than once.
 *
 * Supported channels:
 *  ✅ email           — EmailChannelHandler
 *  ✅ whatsapp        — WhatsAppChannelHandler (Meta Cloud API)
 *  🔲 facebook        — FacebookChannelHandler (placeholder)
 *  🔲 telegram        — TelegramChannelHandler (placeholder)
 *  🔲 sms             — SmsChannelHandler (placeholder)
 */
import {
  Injectable,
  Logger,
  OnModuleInit,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import Redis from 'ioredis';
import {
  Conversation,
  ConversationChannel,
  ConversationStatus,
} from '../conversations/entities/conversation.entity';
import { Message, MessageRole } from '../conversations/entities/message.entity';
import type {
  ChannelHandler,
  InboundMessage,
  OutboundMessage,
} from './interfaces/channel-handler.interface';
import { ChannelType } from './interfaces/channel-handler.interface';
import { EmailChannelHandler } from './email/email-channel.handler';
import { WhatsAppChannelHandler } from './whatsapp/whatsapp-channel.handler';

// ─── Events ───────────────────────────────────────────────────────────────────

export const CHANNEL_MESSAGE_RECEIVED = 'channel.message.received';

export interface ChannelMessageReceivedEvent {
  tenantId: string;
  conversationId: string;
  messageId: string;
  channel: ChannelType;
  from: string;
  body: string;
  inboundMessage: InboundMessage;
}

// ─── Tenant routing config ────────────────────────────────────────────────────

export interface TenantChannelConfig {
  tenantId: string;
  /** Inbound email address that maps to this tenant (e.g. support@customer.com) */
  emailAddress?: string;
  /** WhatsApp phone number ID for this tenant */
  whatsappPhoneNumberId?: string;
  /** Facebook page ID for this tenant */
  facebookPageId?: string;
  /** Telegram bot username for this tenant */
  telegramBotUsername?: string;
  /** Twilio phone number for this tenant */
  twilioPhoneNumber?: string;
}

const DEDUP_KEY_PREFIX = 'channel:dedup:';
const DEDUP_TTL = 120; // 2 minutes — prevent duplicate processing

@Injectable()
export class ChannelRouterService implements OnModuleInit {
  private readonly logger = new Logger(ChannelRouterService.name);
  private redis!: Redis;

  /** Map of registered handlers, keyed by channel type */
  private readonly handlers = new Map<ChannelType, ChannelHandler>();

  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly emailHandler: EmailChannelHandler,
    private readonly whatsappHandler: WhatsAppChannelHandler,
  ) {}

  onModuleInit(): void {
    // Register all live handlers
    this.registerHandler(this.emailHandler);
    this.registerHandler(this.whatsappHandler);

    // Future: uncomment as channels are implemented
    // this.registerHandler(this.facebookHandler);
    // this.registerHandler(this.telegramHandler);
    // this.registerHandler(this.smsHandler);

    // Redis for deduplication
    this.redis = new Redis({
      host: this.configService.get<string>('redis.host', 'localhost'),
      port: this.configService.get<number>('redis.port', 6379),
      password: this.configService.get<string>('redis.password') || undefined,
      lazyConnect: true,
    });
    this.redis.on('error', (err: Error) =>
      this.logger.warn(`ChannelRouter Redis: ${err.message}`),
    );

    this.logger.log(
      `ChannelRouter initialized with channels: [${[...this.handlers.keys()].join(', ')}]`,
    );
  }

  // ─── Handler registry ───────────────────────────────────────────────────────

  registerHandler(handler: ChannelHandler): void {
    this.handlers.set(handler.channelType, handler);
  }

  getHandler(channel: ChannelType): ChannelHandler {
    const handler = this.handlers.get(channel);
    if (!handler) {
      throw new BadRequestException(
        `No handler registered for channel: ${channel}`,
      );
    }
    return handler;
  }

  // ─── Webhook verification ───────────────────────────────────────────────────

  verifyWebhook(
    channel: ChannelType,
    rawBody: Buffer,
    headers: Record<string, string>,
  ): boolean {
    try {
      const handler = this.getHandler(channel);
      return handler.verifyWebhook(rawBody, headers);
    } catch {
      return false;
    }
  }

  // ─── Main inbound routing ───────────────────────────────────────────────────

  /**
   * Route an inbound webhook payload through the full pipeline:
   *  parse → dedup → resolve tenant → resolve prospect → resolve conversation → persist → emit
   */
  async routeInbound(
    channel: ChannelType,
    rawPayload: Record<string, unknown>,
    headers: Record<string, string>,
  ): Promise<{ conversationId: string; messageId: string } | null> {
    const handler = this.getHandler(channel);

    // Parse into canonical format
    const inbound = await handler.parseInbound(rawPayload, headers);
    if (!inbound) {
      this.logger.debug(
        `Channel ${channel}: payload produced no inbound message (likely a status event)`,
      );
      return null;
    }

    // Deduplication check
    const isDuplicate = await this.isDuplicate(
      channel,
      inbound.externalMessageId,
    );
    if (isDuplicate) {
      this.logger.debug(
        `Duplicate message ${inbound.externalMessageId} from ${channel}, skipping`,
      );
      return null;
    }

    // Resolve tenantId from routing config
    const tenantId = await this.resolveTenantId(inbound);
    if (!tenantId) {
      this.logger.warn(
        `Cannot resolve tenant for ${channel} message from ${inbound.from}`,
      );
      return null;
    }

    // Resolve or create prospect
    const prospectId = await this.resolveOrCreateProspect(tenantId, inbound);

    // Resolve or create conversation
    const conversation = await this.resolveOrCreateConversation(
      tenantId,
      prospectId,
      inbound,
    );

    // Persist inbound message
    const message = await this.persistMessage(conversation, tenantId, inbound);

    // Emit event for AI service and gateway to pick up
    const event: ChannelMessageReceivedEvent = {
      tenantId,
      conversationId: conversation.id,
      messageId: message.id,
      channel,
      from: inbound.from,
      body: inbound.body,
      inboundMessage: inbound,
    };

    this.eventEmitter.emit(CHANNEL_MESSAGE_RECEIVED, event);

    this.logger.log(
      `[${channel}] Routed message from ${inbound.from} → conversation ${conversation.id}`,
    );

    return { conversationId: conversation.id, messageId: message.id };
  }

  // ─── Outbound reply ─────────────────────────────────────────────────────────

  /**
   * Send a reply from the conversation system back to the original channel.
   * Called by AI service or human agents after processing.
   */
  async sendReply(
    channel: ChannelType,
    to: string,
    body: string,
    options?: {
      subject?: string;
      replyToMessageId?: string;
    },
  ): Promise<void> {
    const handler = this.getHandler(channel);

    const outbound: OutboundMessage = {
      channel,
      to,
      body,
      subject: options?.subject,
      replyToMessageId: options?.replyToMessageId,
    };

    await handler.sendOutbound(outbound);

    this.logger.debug(`[${channel}] Reply sent to ${to}`);
  }

  // ─── Tenant resolution ──────────────────────────────────────────────────────

  private async resolveTenantId(
    inbound: InboundMessage,
  ): Promise<string | null> {
    // Email: match the `to` address to a tenant's configured inbound email
    if (inbound.channel === ChannelType.EMAIL) {
      const rows = (await this.dataSource.query(
        `SELECT id FROM tenants WHERE metadata->>'inboundEmail' = $1 AND deleted_at IS NULL LIMIT 1`,
        [inbound.to],
      )) as Array<{ id: string }>;

      if (rows[0]) return rows[0].id;

      // Fallback: use the subdomain of the `to` address to find tenant by domain
      const domain = inbound.to.split('@')[1];
      if (domain) {
        const byDomain = (await this.dataSource.query(
          `SELECT id FROM tenants WHERE domain = $1 AND deleted_at IS NULL LIMIT 1`,
          [domain],
        )) as Array<{ id: string }>;
        if (byDomain[0]) return byDomain[0].id;
      }
    }

    // WhatsApp: match by phone number ID in tenant metadata
    if (inbound.channel === ChannelType.WHATSAPP && inbound.to) {
      const byPhone = (await this.dataSource.query(
        `SELECT id FROM tenants WHERE metadata->>'whatsappPhoneNumberId' = $1 AND deleted_at IS NULL LIMIT 1`,
        [inbound.to],
      )) as Array<{ id: string }>;
      if (byPhone[0]) return byPhone[0].id;
    }

    // Default fallback — use first active tenant (dev/single-tenant mode)
    const fallback = (await this.dataSource.query(
      `SELECT id FROM tenants WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`,
    )) as Array<{ id: string }>;

    return fallback[0]?.id ?? null;
  }

  // ─── Prospect resolution ────────────────────────────────────────────────────

  private async resolveOrCreateProspect(
    tenantId: string,
    inbound: InboundMessage,
  ): Promise<string> {
    // Try email lookup for email channel
    if (inbound.channel === ChannelType.EMAIL && inbound.from) {
      const existing = (await this.dataSource.query(
        `SELECT id FROM prospects WHERE tenant_id = $1 AND email = $2 AND deleted_at IS NULL LIMIT 1`,
        [tenantId, inbound.from],
      )) as Array<{ id: string }>;
      if (existing[0]) return existing[0].id;
    }

    // WhatsApp: try phone number lookup
    if (inbound.channel === ChannelType.WHATSAPP && inbound.from) {
      const byPhone = (await this.dataSource.query(
        `SELECT id FROM prospects WHERE tenant_id = $1 AND (phone = $2 OR metadata->>'whatsappPhone' = $2) AND deleted_at IS NULL LIMIT 1`,
        [tenantId, inbound.from],
      )) as Array<{ id: string }>;
      if (byPhone[0]) return byPhone[0].id;
    }

    // Try external channel ID lookup
    const byExternal = (await this.dataSource.query(
      `SELECT id FROM prospects WHERE tenant_id = $1 AND metadata->>'channelId' = $2 AND deleted_at IS NULL LIMIT 1`,
      [tenantId, inbound.from],
    )) as Array<{ id: string }>;
    if (byExternal[0]) return byExternal[0].id;

    // Create new prospect
    const result = (await this.dataSource.query(
      `
      INSERT INTO prospects (id, tenant_id, name, email, status, source, metadata, created_at, updated_at)
      VALUES (gen_random_uuid(), $1, $2, $3, 'new', $4, $5, NOW(), NOW())
      RETURNING id
      `,
      [
        tenantId,
        inbound.fromName ?? inbound.from,
        inbound.channel === ChannelType.EMAIL ? inbound.from : null,
        inbound.channel,
        JSON.stringify({ channelId: inbound.from }),
      ],
    )) as Array<{ id: string }>;

    this.logger.log(
      `Created new prospect for ${inbound.from} (${inbound.channel})`,
    );
    return result[0].id;
  }

  // ─── Conversation resolution ────────────────────────────────────────────────

  private async resolveOrCreateConversation(
    tenantId: string,
    prospectId: string,
    inbound: InboundMessage,
  ): Promise<Conversation> {
    const channelEnum = this.mapChannelType(inbound.channel);

    // Re-use an active conversation for same prospect + channel (within 24h)
    const existing = await this.conversationRepo.findOne({
      where: {
        tenantId,
        prospectId,
        channel: channelEnum,
        status: ConversationStatus.ACTIVE,
      },
      order: { updatedAt: 'DESC' },
    });

    // For email: re-use if within 24h window (thread grouping)
    if (existing) {
      const ageHours =
        (Date.now() - existing.updatedAt.getTime()) / (1000 * 60 * 60);
      if (ageHours < 24) {
        return existing;
      }
    }

    // Create new conversation
    const conversation = this.conversationRepo.create({
      tenantId,
      prospectId,
      channel: channelEnum,
      subject:
        inbound.subject ??
        `${inbound.channel} conversation from ${inbound.from}`,
      status: ConversationStatus.ACTIVE,
      aiHandled: true,
      externalId: inbound.externalMessageId,
    });

    return this.conversationRepo.save(conversation);
  }

  // ─── Message persistence ────────────────────────────────────────────────────

  private async persistMessage(
    conversation: Conversation,
    tenantId: string,
    inbound: InboundMessage,
  ): Promise<Message> {
    const message = this.messageRepo.create({
      tenantId,
      conversationId: conversation.id,
      role: MessageRole.USER,
      content: inbound.body,
      metadata: {
        channel: inbound.channel,
        from: inbound.from,
        externalMessageId: inbound.externalMessageId,
        subject: inbound.subject,
        attachmentCount: inbound.attachments.length,
      },
      isHidden: false,
    });

    return this.messageRepo.save(message);
  }

  // ─── Deduplication ──────────────────────────────────────────────────────────

  private async isDuplicate(
    channel: ChannelType,
    externalId: string,
  ): Promise<boolean> {
    const key = `${DEDUP_KEY_PREFIX}${channel}:${externalId}`;
    try {
      const result = await this.redis.set(key, '1', 'EX', DEDUP_TTL, 'NX');
      return result === null; // null means key existed → duplicate
    } catch {
      return false; // Redis unavailable — process optimistically
    }
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private mapChannelType(channel: ChannelType): ConversationChannel {
    const map: Record<ChannelType, ConversationChannel> = {
      [ChannelType.EMAIL]: ConversationChannel.EMAIL,
      [ChannelType.WHATSAPP]: ConversationChannel.WHATSAPP,
      [ChannelType.FACEBOOK]: ConversationChannel.FACEBOOK,
      [ChannelType.TELEGRAM]: ConversationChannel.TELEGRAM,
      [ChannelType.SMS]: ConversationChannel.SMS,
      [ChannelType.WEB]: ConversationChannel.WEB,
    };
    return map[channel] ?? ConversationChannel.WEB;
  }
}
