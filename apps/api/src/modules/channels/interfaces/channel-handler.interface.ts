/**
 * ChannelHandler — common interface all channel adapters must implement.
 *
 * Each channel (email, WhatsApp, Telegram, etc.) normalizes incoming
 * webhook payloads into a canonical InboundMessage and delivers outbound
 * replies in the channel's native format.
 *
 * The ChannelRouter calls handleInbound() on every incoming webhook,
 * and sendOutbound() whenever the conversation system needs to reply.
 */

export interface InboundMessage {
  /** Canonical channel identifier */
  channel: ChannelType;

  /** Unique ID of this message in the source channel (for dedup) */
  externalMessageId: string;

  /** Sender's external identifier (email address, phone, page-scoped ID, etc.) */
  from: string;

  /** Optional display name of sender */
  fromName: string | null;

  /** Recipient address (e.g. support@company.com for email, page ID for FB) */
  to: string;

  /** Plain-text body of the message */
  body: string;

  /** Optional subject (email) */
  subject: string | null;

  /** Optional attachments */
  attachments: InboundAttachment[];

  /** Raw webhook payload for traceability */
  rawPayload: Record<string, unknown>;

  /** When the message was sent in the source channel (UTC) */
  sentAt: Date;
}

export interface InboundAttachment {
  filename: string;
  contentType: string;
  size: number;
  url?: string; // pre-signed URL if already stored
  data?: Buffer; // inline data if small
}

export interface OutboundMessage {
  channel: ChannelType;
  to: string; // channel-specific address
  body: string;
  subject?: string; // email subject
  replyToMessageId?: string;
  attachments?: OutboundAttachment[];
}

export interface OutboundAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

export enum ChannelType {
  EMAIL = 'email',
  WHATSAPP = 'whatsapp',
  FACEBOOK = 'facebook',
  TELEGRAM = 'telegram',
  SMS = 'sms',
  WEB = 'web',
}

export interface ChannelHandler {
  readonly channelType: ChannelType;

  /**
   * Parse and validate a raw webhook payload into a canonical InboundMessage.
   * Returns null if the payload should be ignored (e.g. delivery receipt).
   */
  parseInbound(
    rawPayload: Record<string, unknown>,
    headers: Record<string, string>,
  ): Promise<InboundMessage | null>;

  /**
   * Send a reply message via this channel.
   */
  sendOutbound(message: OutboundMessage): Promise<void>;

  /**
   * Verify the authenticity of an incoming webhook (HMAC signature, etc.).
   * Returns true if the signature is valid.
   */
  verifyWebhook(rawBody: Buffer, headers: Record<string, string>): boolean;
}
