/**
 * Future channel placeholder handlers.
 *
 * Each class satisfies the ChannelHandler interface but throws
 * NotImplementedException until the real SDK integration is added.
 *
 * Wire each into ChannelsModule providers and ChannelRouter when ready.
 */
import { Injectable } from '@nestjs/common';
import type {
  ChannelHandler,
  InboundMessage,
  OutboundMessage,
} from '../interfaces/channel-handler.interface';
import { ChannelType } from '../interfaces/channel-handler.interface';

function notImplemented(channel: string): never {
  throw new Error(`${channel} channel not yet implemented`);
}

// ─── WhatsApp Business API ───────────────────────────────────────────────────

/**
 * WhatsApp Business API channel handler (placeholder).
 *
 * When implementing:
 *  - Register a Meta Cloud API app at developers.facebook.com
 *  - Use @facebookarchive/whatsapp-business SDK or direct Graph API calls
 *  - Verify webhook with X-Hub-Signature-256 (SHA256 HMAC of raw body)
 *  - Send messages via POST /v17.0/{phone-number-id}/messages
 *  - Handle different message types: text, image, document, audio
 *
 * Env vars needed:
 *   WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN, WHATSAPP_WEBHOOK_SECRET
 */
@Injectable()
export class WhatsAppChannelHandler implements ChannelHandler {
  readonly channelType = ChannelType.WHATSAPP;

  async parseInbound(
    rawPayload: Record<string, unknown>,
  ): Promise<InboundMessage | null> {
    // TODO: Parse Meta Cloud API webhook payload
    // Shape: { object: 'whatsapp_business_account', entry: [{ changes: [{ value: { messages: [] } }] }] }
    notImplemented('WhatsApp');
  }

  async sendOutbound(message: OutboundMessage): Promise<void> {
    // TODO: POST to https://graph.facebook.com/v17.0/{phoneNumberId}/messages
    notImplemented('WhatsApp');
  }

  verifyWebhook(rawBody: Buffer, headers: Record<string, string>): boolean {
    // TODO: Verify X-Hub-Signature-256
    notImplemented('WhatsApp');
  }
}

// ─── Facebook Messenger ───────────────────────────────────────────────────────

/**
 * Facebook Messenger channel handler (placeholder).
 *
 * When implementing:
 *  - Use Facebook Graph API /me/messages endpoint
 *  - Verify webhook with X-Hub-Signature-256 (same pattern as WhatsApp)
 *  - Handle postback, quick_reply, and text message types
 *  - Manage page access tokens per tenant
 *
 * Env vars needed:
 *   FACEBOOK_PAGE_ACCESS_TOKEN, FACEBOOK_VERIFY_TOKEN, FACEBOOK_APP_SECRET
 */
@Injectable()
export class FacebookChannelHandler implements ChannelHandler {
  readonly channelType = ChannelType.FACEBOOK;

  async parseInbound(
    rawPayload: Record<string, unknown>,
  ): Promise<InboundMessage | null> {
    // TODO: Parse Messenger webhook — entry[].messaging[].message.text
    notImplemented('Facebook Messenger');
  }

  async sendOutbound(message: OutboundMessage): Promise<void> {
    // TODO: POST to https://graph.facebook.com/v17.0/me/messages
    notImplemented('Facebook Messenger');
  }

  verifyWebhook(rawBody: Buffer, headers: Record<string, string>): boolean {
    // TODO: Verify X-Hub-Signature-256 with FACEBOOK_APP_SECRET
    notImplemented('Facebook Messenger');
  }
}

// ─── Telegram ─────────────────────────────────────────────────────────────────

/**
 * Telegram Bot API channel handler (placeholder).
 *
 * When implementing:
 *  - Use telegraf or node-telegram-bot-api SDK
 *  - Register webhook via setWebhook API call
 *  - Validate secret_token header for security
 *  - Handle Update types: message, callback_query, inline_query
 *
 * Env vars needed:
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET
 */
@Injectable()
export class TelegramChannelHandler implements ChannelHandler {
  readonly channelType = ChannelType.TELEGRAM;

  async parseInbound(
    rawPayload: Record<string, unknown>,
  ): Promise<InboundMessage | null> {
    // TODO: Parse Telegram Update — update.message.text, update.message.from
    notImplemented('Telegram');
  }

  async sendOutbound(message: OutboundMessage): Promise<void> {
    // TODO: POST to https://api.telegram.org/bot{token}/sendMessage
    notImplemented('Telegram');
  }

  verifyWebhook(rawBody: Buffer, headers: Record<string, string>): boolean {
    // TODO: Verify X-Telegram-Bot-Api-Secret-Token header
    notImplemented('Telegram');
  }
}

// ─── SMS (Twilio) ──────────────────────────────────────────────────────────────

/**
 * SMS channel handler via Twilio (placeholder).
 *
 * When implementing:
 *  - Use twilio SDK: new Twilio(accountSid, authToken)
 *  - Verify webhooks with X-Twilio-Signature (HMAC-SHA1 of URL + sorted params)
 *  - Handle TwiML responses for sync or async webhook acknowledgements
 *  - Support MMS attachments via MediaUrl parameters
 *
 * Env vars needed:
 *   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER
 */
@Injectable()
export class SmsChannelHandler implements ChannelHandler {
  readonly channelType = ChannelType.SMS;

  async parseInbound(
    rawPayload: Record<string, unknown>,
  ): Promise<InboundMessage | null> {
    // TODO: Parse Twilio form-encoded webhook — From, Body, MessageSid
    notImplemented('SMS');
  }

  async sendOutbound(message: OutboundMessage): Promise<void> {
    // TODO: client.messages.create({ to: message.to, from: TWILIO_PHONE_NUMBER, body: message.body })
    notImplemented('SMS');
  }

  verifyWebhook(rawBody: Buffer, headers: Record<string, string>): boolean {
    // TODO: Verify X-Twilio-Signature
    notImplemented('SMS');
  }
}
