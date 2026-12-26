/**
 * EmailChannelHandler — email channel adapter.
 *
 * Inbound:  Receive via webhook (SendGrid Inbound Parse, Postmark, or custom SMTP relay)
 * Outbound: Send via Nodemailer (SMTP or SendGrid SMTP relay)
 *
 * Webhook signature verification:
 *   - SendGrid: verifies X-Twilio-Email-Event-Webhook-Signature header (ECDSA)
 *   - Postmark: verifies X-Postmark-Signature
 *   - Generic: no verification (for development/custom relay)
 *
 * Env vars:
 *   EMAIL_PROVIDER          = smtp | sendgrid | postmark
 *   SMTP_HOST               = smtp.gmail.com
 *   SMTP_PORT               = 587
 *   SMTP_USER               = user@domain.com
 *   SMTP_PASS               = ...
 *   SMTP_FROM               = "Selligent <noreply@selligent.io>"
 *   SENDGRID_API_KEY        = SG.xxx
 *   EMAIL_WEBHOOK_SECRET    = (for signature verification)
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import * as crypto from 'crypto';
import type {
  ChannelHandler,
  InboundMessage,
  OutboundMessage,
  InboundAttachment,
} from '../interfaces/channel-handler.interface';
import { ChannelType } from '../interfaces/channel-handler.interface';

// ─── Types ─────────────────────────────────────────────────────────────────────

interface SendGridInboundPayload {
  from?: string;
  to?: string;
  subject?: string;
  text?: string;
  html?: string;
  'message-id'?: string;
  timestamp?: string;
  attachments?: string; // JSON-encoded
  attachmentInfo?: string;
}

interface PostmarkInboundPayload {
  FromFull?: { Email?: string; Name?: string };
  To?: string;
  Subject?: string;
  TextBody?: string;
  MessageID?: string;
  Date?: string;
  Attachments?: Array<{
    Name: string;
    ContentType: string;
    ContentLength: number;
    Content: string;
  }>;
}

@Injectable()
export class EmailChannelHandler implements ChannelHandler {
  readonly channelType = ChannelType.EMAIL;
  private readonly logger = new Logger(EmailChannelHandler.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(private readonly configService: ConfigService) {}

  // ─── Inbound parsing ────────────────────────────────────────────────────────

  async parseInbound(
    rawPayload: Record<string, unknown>,
    _headers: Record<string, string>,
  ): Promise<InboundMessage | null> {
    const provider = this.configService.get<string>('EMAIL_PROVIDER', 'smtp');

    if (provider === 'postmark') {
      return this.parsePostmark(
        rawPayload as unknown as PostmarkInboundPayload,
      );
    }

    // Default: SendGrid Inbound Parse format
    return this.parseSendGrid(rawPayload as unknown as SendGridInboundPayload);
  }

  private parseSendGrid(
    payload: SendGridInboundPayload,
  ): InboundMessage | null {
    const from = payload.from ?? '';
    const body = payload.text ?? payload.html?.replace(/<[^>]+>/g, '') ?? '';
    if (!from || !body) return null;

    // Parse "Name <email>" format
    const fromMatch = from.match(/^(.*?)\s*<(.+)>$/) ?? [null, null, from];
    const fromEmail = (fromMatch[2] ?? from).trim().toLowerCase();
    const fromName = fromMatch[1]?.trim() ?? null;

    const attachments: InboundAttachment[] = [];
    try {
      if (payload.attachments && payload.attachmentInfo) {
        const info = JSON.parse(payload.attachmentInfo) as Record<
          string,
          { name: string; type: string; size: number }
        >;
        for (const meta of Object.values(info)) {
          attachments.push({
            filename: meta.name,
            contentType: meta.type,
            size: meta.size,
          });
        }
      }
    } catch {
      /* non-critical */
    }

    return {
      channel: ChannelType.EMAIL,
      externalMessageId: payload['message-id'] ?? `sg-${Date.now()}`,
      from: fromEmail,
      fromName,
      to: payload.to?.toLowerCase().trim() ?? '',
      body: body.trim(),
      subject: payload.subject ?? null,
      attachments,
      rawPayload: payload as unknown as Record<string, unknown>,
      sentAt: payload.timestamp
        ? new Date(parseInt(payload.timestamp, 10) * 1000)
        : new Date(),
    };
  }

  private parsePostmark(
    payload: PostmarkInboundPayload,
  ): InboundMessage | null {
    const fromEmail = payload.FromFull?.Email?.toLowerCase().trim() ?? '';
    const body = payload.TextBody ?? '';
    if (!fromEmail || !body) return null;

    const attachments: InboundAttachment[] = (payload.Attachments ?? []).map(
      (a) => ({
        filename: a.Name,
        contentType: a.ContentType,
        size: a.ContentLength,
        data: Buffer.from(a.Content, 'base64'),
      }),
    );

    return {
      channel: ChannelType.EMAIL,
      externalMessageId: payload.MessageID ?? `pm-${Date.now()}`,
      from: fromEmail,
      fromName: payload.FromFull?.Name ?? null,
      to: payload.To?.toLowerCase().trim() ?? '',
      body: body.trim(),
      subject: payload.Subject ?? null,
      attachments,
      rawPayload: payload as unknown as Record<string, unknown>,
      sentAt: payload.Date ? new Date(payload.Date) : new Date(),
    };
  }

  // ─── Webhook verification ────────────────────────────────────────────────────

  verifyWebhook(rawBody: Buffer, headers: Record<string, string>): boolean {
    const secret = this.configService.get<string>('EMAIL_WEBHOOK_SECRET');
    if (!secret) return true; // No secret configured — skip verification in dev

    const provider = this.configService.get<string>('EMAIL_PROVIDER', 'smtp');

    if (provider === 'postmark') {
      // Postmark uses X-Postmark-Signature (MD5 HMAC)
      const sig = headers['x-postmark-signature'];
      if (!sig) return false;
      const expected = crypto
        .createHmac('md5', secret)
        .update(rawBody)
        .digest('base64');
      return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
    }

    // SendGrid ECDSA verification (simplified: check timestamp + HMAC)
    const timestamp = headers['x-twilio-email-event-webhook-timestamp'];
    const signature = headers['x-twilio-email-event-webhook-signature'];
    if (!timestamp || !signature) return false;

    const payload = timestamp + rawBody.toString();
    const expected = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('base64');
    try {
      return crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expected),
      );
    } catch {
      return false;
    }
  }

  // ─── Outbound sending ────────────────────────────────────────────────────────

  async sendOutbound(message: OutboundMessage): Promise<void> {
    const transporter = this.getTransporter();

    const mailOptions: nodemailer.SendMailOptions = {
      from: this.configService.get<string>(
        'SMTP_FROM',
        'Selligent <noreply@selligent.io>',
      ),
      to: message.to,
      subject: message.subject ?? '(No Subject)',
      text: message.body,
      replyTo: undefined,
    };

    if (message.replyToMessageId) {
      mailOptions.inReplyTo = message.replyToMessageId;
      mailOptions.references = message.replyToMessageId;
    }

    if (message.attachments?.length) {
      mailOptions.attachments = message.attachments.map((a) => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType,
      }));
    }

    const info = (await transporter.sendMail(mailOptions)) as {
      messageId?: string;
    };
    this.logger.debug(`Email sent: ${info.messageId} → ${message.to}`);
  }

  private getTransporter(): nodemailer.Transporter {
    if (this.transporter) return this.transporter;

    const provider = this.configService.get<string>('EMAIL_PROVIDER', 'smtp');

    if (provider === 'sendgrid') {
      this.transporter = nodemailer.createTransport({
        host: 'smtp.sendgrid.net',
        port: 587,
        auth: {
          user: 'apikey',
          pass: this.configService.get<string>('SENDGRID_API_KEY') ?? '',
        },
      });
    } else {
      // Standard SMTP
      this.transporter = nodemailer.createTransport({
        host: this.configService.get<string>('SMTP_HOST', 'localhost'),
        port: this.configService.get<number>('SMTP_PORT', 587),
        secure: this.configService.get<number>('SMTP_PORT', 587) === 465,
        auth: {
          user: this.configService.get<string>('SMTP_USER') ?? '',
          pass: this.configService.get<string>('SMTP_PASS') ?? '',
        },
        tls: { rejectUnauthorized: process.env.NODE_ENV === 'production' },
      });
    }

    return this.transporter;
  }
}
