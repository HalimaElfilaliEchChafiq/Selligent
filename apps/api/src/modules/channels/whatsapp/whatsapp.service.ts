/**
 * WhatsAppService — core service for Meta Cloud API v17.0 communication.
 *
 * Handles:
 *  - Sending text, template, document, image, and interactive messages
 *  - 24-hour customer service window enforcement
 *  - Media upload for document/image sharing
 *  - Automated follow-up scheduling via BullMQ
 *
 * Env vars:
 *   WHATSAPP_PHONE_NUMBER_ID  — Meta phone number ID
 *   WHATSAPP_ACCESS_TOKEN     — Permanent or system user access token
 *   WHATSAPP_APP_SECRET       — Meta app secret (for webhook signature verification)
 *   WHATSAPP_VERIFY_TOKEN     — Webhook verification token (set during setup)
 *   WHATSAPP_API_VERSION      — Graph API version (default: v17.0)
 */
import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bull';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Queue } from 'bull';
import * as crypto from 'crypto';

import { QUEUES } from '../../../jobs/jobs.module';
import {
  Conversation,
  ConversationChannel,
} from '../../conversations/entities/conversation.entity';

/** Graph API base URL */
const GRAPH_API_BASE = 'https://graph.facebook.com';

/** 24-hour window in milliseconds */
const SESSION_WINDOW_MS = 24 * 60 * 60 * 1000;

// ─── Meta API Types ───────────────────────────────────────────────────────────

export interface WhatsAppSendResult {
  messaging_product: string;
  contacts: Array<{ input: string; wa_id: string }>;
  messages: Array<{ id: string }>;
}

interface MetaApiError {
  error: {
    message: string;
    type: string;
    code: number;
    error_subcode?: number;
    fbtrace_id?: string;
  };
}

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);
  private readonly phoneNumberId: string;
  private readonly accessToken: string;
  private readonly appSecret: string;
  private readonly verifyToken: string;
  private readonly apiVersion: string;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    private readonly dataSource: DataSource,
    @InjectQueue(QUEUES.WEBHOOKS)
    private readonly webhookQueue: Queue,
  ) {
    this.phoneNumberId =
      this.configService.get<string>('WHATSAPP_PHONE_NUMBER_ID') ?? '';
    this.accessToken =
      this.configService.get<string>('WHATSAPP_ACCESS_TOKEN') ?? '';
    this.appSecret =
      this.configService.get<string>('WHATSAPP_APP_SECRET') ?? '';
    this.verifyToken =
      this.configService.get<string>('WHATSAPP_VERIFY_TOKEN') ?? '';
    this.apiVersion =
      this.configService.get<string>('WHATSAPP_API_VERSION') ?? 'v17.0';

    if (!this.phoneNumberId || !this.accessToken) {
      this.logger.warn(
        'WhatsApp credentials not configured — API calls will fail until WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN are set',
      );
    }
  }

  // ─── Public getters ─────────────────────────────────────────────────────────

  getPhoneNumberId(): string {
    return this.phoneNumberId;
  }

  getVerifyToken(): string {
    return this.verifyToken;
  }

  getAppSecret(): string {
    return this.appSecret;
  }

  // ─── Message Sending ────────────────────────────────────────────────────────

  /**
   * Send a text message. If outside the 24h window, throws — caller must use sendTemplate().
   */
  async sendText(to: string, text: string): Promise<WhatsAppSendResult> {
    const inSession = await this.isWithinSessionWindow(to);
    if (!inSession) {
      throw new BadRequestException(
        `Cannot send freeform text to ${to}: outside 24h customer service window. Use a pre-approved template message instead.`,
      );
    }

    return this.callSendApi({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: this.normalizePhone(to),
      type: 'text',
      text: { preview_url: true, body: text },
    });
  }

  /**
   * Send a pre-approved template message (works outside the 24h window).
   */
  async sendTemplate(
    to: string,
    templateName: string,
    languageCode: string = 'en_US',
    variables: string[] = [],
  ): Promise<WhatsAppSendResult> {
    const components: Array<Record<string, unknown>> = [];

    if (variables.length > 0) {
      components.push({
        type: 'body',
        parameters: variables.map((v) => ({ type: 'text', text: v })),
      });
    }

    return this.callSendApi({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: this.normalizePhone(to),
      type: 'template',
      template: {
        name: templateName,
        language: { code: languageCode },
        components: components.length > 0 ? components : undefined,
      },
    });
  }

  /**
   * Send a document via WhatsApp.
   */
  async sendDocument(
    to: string,
    documentUrl: string,
    filename: string,
    caption?: string,
  ): Promise<WhatsAppSendResult> {
    const inSession = await this.isWithinSessionWindow(to);
    if (!inSession) {
      throw new BadRequestException(
        `Cannot send document to ${to}: outside 24h window. Send a template first to re-open the session.`,
      );
    }

    return this.callSendApi({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: this.normalizePhone(to),
      type: 'document',
      document: {
        link: documentUrl,
        filename,
        caption: caption ?? undefined,
      },
    });
  }

  /**
   * Send an image via WhatsApp.
   */
  async sendImage(
    to: string,
    imageUrl: string,
    caption?: string,
  ): Promise<WhatsAppSendResult> {
    const inSession = await this.isWithinSessionWindow(to);
    if (!inSession) {
      throw new BadRequestException(
        `Cannot send image to ${to}: outside 24h window. Send a template first.`,
      );
    }

    return this.callSendApi({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: this.normalizePhone(to),
      type: 'image',
      image: {
        link: imageUrl,
        caption: caption ?? undefined,
      },
    });
  }

  /**
   * Send an interactive message with buttons or a list.
   */
  async sendInteractive(
    to: string,
    interactive: Record<string, unknown>,
  ): Promise<WhatsAppSendResult> {
    const inSession = await this.isWithinSessionWindow(to);
    if (!inSession) {
      throw new BadRequestException(
        `Cannot send interactive message to ${to}: outside 24h window.`,
      );
    }

    return this.callSendApi({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: this.normalizePhone(to),
      type: 'interactive',
      interactive,
    });
  }

  /**
   * Mark a message as read (double blue ticks).
   */
  async markAsRead(messageId: string): Promise<void> {
    await this.callSendApi({
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: messageId,
    });
  }

  // ─── 24-Hour Session Window ─────────────────────────────────────────────────

  /**
   * Check if we're within the 24h customer service window for a phone number.
   * The window opens when the customer sends us a message and closes 24h later.
   */
  async isWithinSessionWindow(phoneNumber: string): Promise<boolean> {
    const normalized = this.normalizePhone(phoneNumber);

    // Look for the most recent inbound message from this number
    const result = (await this.dataSource.query(
      `
      SELECT c.updated_at
      FROM conversations c
      JOIN messages m ON m.conversation_id = c.id
      WHERE c.channel = $1
        AND c.metadata->>'whatsappPhone' = $2
        AND m.role = 'user'
        AND c.deleted_at IS NULL
      ORDER BY m.created_at DESC
      LIMIT 1
      `,
      [ConversationChannel.WHATSAPP, normalized],
    )) as Array<{ updated_at: Date }>;

    if (!result[0]) {
      return false; // No inbound message found
    }

    const lastInbound = new Date(result[0].updated_at);
    return Date.now() - lastInbound.getTime() < SESSION_WINDOW_MS;
  }

  /**
   * Get session status for a phone number.
   */
  async getSessionStatus(phoneNumber: string): Promise<{
    inSession: boolean;
    lastInboundAt: Date | null;
    expiresAt: Date | null;
    requiresTemplate: boolean;
  }> {
    const normalized = this.normalizePhone(phoneNumber);

    const result = (await this.dataSource.query(
      `
      SELECT m.created_at
      FROM conversations c
      JOIN messages m ON m.conversation_id = c.id
      WHERE c.channel = $1
        AND c.metadata->>'whatsappPhone' = $2
        AND m.role = 'user'
        AND c.deleted_at IS NULL
      ORDER BY m.created_at DESC
      LIMIT 1
      `,
      [ConversationChannel.WHATSAPP, normalized],
    )) as Array<{ created_at: Date }>;

    if (!result[0]) {
      return {
        inSession: false,
        lastInboundAt: null,
        expiresAt: null,
        requiresTemplate: true,
      };
    }

    const lastInbound = new Date(result[0].created_at);
    const expiresAt = new Date(lastInbound.getTime() + SESSION_WINDOW_MS);
    const inSession = Date.now() < expiresAt.getTime();

    return {
      inSession,
      lastInboundAt: lastInbound,
      expiresAt,
      requiresTemplate: !inSession,
    };
  }

  // ─── Automated Follow-Ups ──────────────────────────────────────────────────

  /**
   * Schedule a follow-up template message to be sent after a delay.
   */
  async scheduleFollowUp(
    phoneNumber: string,
    templateName: string,
    languageCode: string,
    variables: string[],
    delayMinutes: number,
    prospectId?: string,
  ): Promise<string> {
    const jobId = `wa-followup-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

    await this.webhookQueue.add(
      'whatsapp-followup',
      {
        phoneNumber: this.normalizePhone(phoneNumber),
        templateName,
        languageCode,
        variables,
        prospectId,
      },
      {
        jobId,
        delay: delayMinutes * 60 * 1000,
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      },
    );

    this.logger.log(
      `Follow-up scheduled — phone=${phoneNumber}, template=${templateName}, delay=${delayMinutes}min, jobId=${jobId}`,
    );

    return jobId;
  }

  // ─── Webhook Signature Verification ────────────────────────────────────────

  /**
   * Verify the X-Hub-Signature-256 header from Meta's webhook delivery.
   */
  verifySignature(rawBody: Buffer, signatureHeader: string): boolean {
    if (!this.appSecret) {
      this.logger.warn(
        'WHATSAPP_APP_SECRET not configured — skipping signature verification',
      );
      return true;
    }

    if (!signatureHeader) {
      return false;
    }

    const expectedSignature =
      'sha256=' +
      crypto.createHmac('sha256', this.appSecret).update(rawBody).digest('hex');

    return crypto.timingSafeEqual(
      Buffer.from(signatureHeader),
      Buffer.from(expectedSignature),
    );
  }

  // ─── Graph API Call ─────────────────────────────────────────────────────────

  /**
   * Make a POST request to the WhatsApp Cloud API messages endpoint.
   */
  private async callSendApi(
    payload: Record<string, unknown>,
  ): Promise<WhatsAppSendResult> {
    const url = `${GRAPH_API_BASE}/${this.apiVersion}/${this.phoneNumberId}/messages`;

    this.logger.debug(
      `WhatsApp API call → ${url}, type=${(payload.type as string) ?? 'status'}`,
    );

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.accessToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as WhatsAppSendResult | MetaApiError;

      if (!response.ok) {
        const err = data as MetaApiError;
        const errorMsg = err.error?.message ?? `HTTP ${response.status}`;
        this.logger.error(
          `WhatsApp API error: ${errorMsg} (code=${err.error?.code})`,
        );
        throw new BadRequestException(`WhatsApp API error: ${errorMsg}`);
      }

      const result = data as WhatsAppSendResult;
      this.logger.log(
        `Message sent — to=${payload.to as string}, messageId=${result.messages?.[0]?.id}`,
      );
      return result;
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      this.logger.error(`WhatsApp API call failed: ${(err as Error).message}`);
      throw new BadRequestException(
        `WhatsApp API call failed: ${(err as Error).message}`,
      );
    }
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  /**
   * Normalize a phone number to E.164 format (strip non-digits, ensure + prefix).
   */
  private normalizePhone(phone: string): string {
    const digits = phone.replace(/[^\d+]/g, '');
    return digits.startsWith('+') ? digits.substring(1) : digits;
  }
}
