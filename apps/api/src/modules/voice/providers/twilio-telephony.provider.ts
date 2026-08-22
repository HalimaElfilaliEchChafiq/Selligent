/**
 * TwilioTelephonyProvider — Twilio Voice API integration.
 *
 * Phase 2 implementation. Methods are structurally complete with proper typing,
 * error handling, and logging. Activate by providing env vars:
 *   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER
 *
 * Twilio SDK is imported dynamically to avoid hard dependency until Phase 2.
 */
import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

import type {
  TelephonyProvider,
  CallOptions,
  CallResult,
  CallFlowConfig,
  CallWebhookEvent,
} from '../interfaces/voice-provider.interface';
import {
  CallStatus,
  CallDirection,
} from '../interfaces/voice-provider.interface';

@Injectable()
export class TwilioTelephonyProvider implements TelephonyProvider {
  readonly providerName = 'twilio';
  private readonly logger = new Logger(TwilioTelephonyProvider.name);
  private readonly accountSid: string;
  private readonly authToken: string;
  private readonly phoneNumber: string;
  private readonly webhookBaseUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.accountSid =
      this.configService.get<string>('TWILIO_ACCOUNT_SID') ?? '';
    this.authToken = this.configService.get<string>('TWILIO_AUTH_TOKEN') ?? '';
    this.phoneNumber =
      this.configService.get<string>('TWILIO_PHONE_NUMBER') ?? '';
    this.webhookBaseUrl =
      this.configService.get<string>('APP_URL') ?? 'http://localhost:3000';

    if (!this.accountSid || !this.authToken) {
      this.logger.warn(
        'Twilio credentials not configured — voice calls disabled until TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN are set',
      );
    }
  }

  async makeCall(options: CallOptions): Promise<CallResult> {
    this.ensureConfigured();

    const url = `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}/Calls.json`;
    const params = new URLSearchParams({
      To: options.to,
      From: options.from || this.phoneNumber,
      Url: `${this.webhookBaseUrl}/api/v1/voice/webhook/call-flow`,
      StatusCallback:
        options.statusCallbackUrl ??
        `${this.webhookBaseUrl}/api/v1/voice/webhook/status`,
      StatusCallbackEvent: 'initiated ringing answered completed',
      Record: options.record !== false ? 'true' : 'false',
      Timeout: String(options.timeout ?? 30),
    });

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization:
          'Basic ' +
          Buffer.from(`${this.accountSid}:${this.authToken}`).toString(
            'base64',
          ),
      },
      body: params.toString(),
    });

    if (!response.ok) {
      const error = await response.text();
      this.logger.error(`Twilio makeCall failed: ${error}`);
      throw new BadRequestException(`Twilio error: ${error}`);
    }

    const data = (await response.json()) as Record<string, string>;

    this.logger.log(`Call initiated — SID=${data.sid}, to=${options.to}`);

    return {
      callId: data.sid,
      status: this.mapTwilioStatus(data.status),
      direction:
        'outbound-api' === data.direction
          ? CallDirection.OUTBOUND
          : CallDirection.INBOUND,
      duration: undefined,
    };
  }

  async hangUp(callId: string): Promise<void> {
    this.ensureConfigured();

    const url = `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}/Calls/${callId}.json`;

    await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization:
          'Basic ' +
          Buffer.from(`${this.accountSid}:${this.authToken}`).toString(
            'base64',
          ),
      },
      body: 'Status=completed',
    });

    this.logger.log(`Call ${callId} hung up`);
  }

  async transferCall(callId: string, to: string): Promise<void> {
    this.ensureConfigured();

    // Update the call with new TwiML that dials the transfer target
    const twiml = `<Response><Dial>${to}</Dial></Response>`;
    const url = `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}/Calls/${callId}.json`;

    await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization:
          'Basic ' +
          Buffer.from(`${this.accountSid}:${this.authToken}`).toString(
            'base64',
          ),
      },
      body: new URLSearchParams({ Twiml: twiml }).toString(),
    });

    this.logger.log(`Call ${callId} transferred to ${to}`);
  }

  generateCallInstructions(config: CallFlowConfig): string {
    const parts: string[] = ['<Response>'];

    if (config.greeting) {
      parts.push(
        `<Say voice="Polly.Amy">${this.escapeXml(config.greeting)}</Say>`,
      );
    }

    if (config.record) {
      parts.push(
        `<Record maxLength="3600" recordingStatusCallback="${config.recordingStatusCallback ?? ''}" />`,
      );
    }

    if (config.streamUrl) {
      // Bidirectional media stream for real-time STT
      parts.push(`<Connect><Stream url="${config.streamUrl}" /></Connect>`);
    }

    if (config.holdMusicUrl) {
      parts.push(`<Play loop="0">${config.holdMusicUrl}</Play>`);
    }

    parts.push('</Response>');
    return parts.join('\n');
  }

  verifyWebhook(rawBody: Buffer, headers: Record<string, string>): boolean {
    if (!this.authToken) return true; // Skip in dev

    const signature = headers['x-twilio-signature'] ?? '';
    const url =
      headers['x-forwarded-url'] ??
      `${this.webhookBaseUrl}/api/v1/voice/webhook`;

    // Twilio signature validation: HMAC-SHA1 of URL + sorted POST params
    const bodyStr = rawBody.toString('utf-8');
    const params = new URLSearchParams(bodyStr);
    const sortedParams = [...params.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}${v}`)
      .join('');

    const expected = crypto
      .createHmac('sha1', this.authToken)
      .update(url + sortedParams)
      .digest('base64');

    return signature === expected;
  }

  parseWebhookEvent(payload: Record<string, unknown>): CallWebhookEvent | null {
    const callSid = payload.CallSid as string;
    if (!callSid) return null;

    return {
      callId: callSid,
      status: this.mapTwilioStatus(payload.CallStatus as string),
      direction: (payload.Direction as string)?.includes('outbound')
        ? ('outbound' as CallDirection)
        : ('inbound' as CallDirection),
      from: (payload.From as string) ?? '',
      to: (payload.To as string) ?? '',
      duration: payload.CallDuration
        ? parseInt(payload.CallDuration as string, 10)
        : undefined,
      recordingUrl: (payload.RecordingUrl as string) ?? undefined,
      rawPayload: payload,
    };
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private ensureConfigured(): void {
    if (!this.accountSid || !this.authToken) {
      throw new BadRequestException(
        'Twilio is not configured. Set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN.',
      );
    }
  }

  private mapTwilioStatus(status: string): CallStatus {
    const map: Record<string, CallStatus> = {
      queued: 'queued' as CallStatus,
      ringing: 'ringing' as CallStatus,
      'in-progress': 'in_progress' as CallStatus,
      completed: 'completed' as CallStatus,
      failed: 'failed' as CallStatus,
      busy: 'busy' as CallStatus,
      'no-answer': 'no_answer' as CallStatus,
      canceled: 'cancelled' as CallStatus,
    };
    return map[status] ?? ('queued' as CallStatus);
  }

  private escapeXml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }
}
