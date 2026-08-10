/**
 * WebhookDispatchService — enqueues outgoing webhook deliveries into BullMQ.
 *
 * Called by WebhookEventsService (internal event listeners) and
 * WebhookEndpointController (test ping).
 *
 * Also provides the HMAC signing and verification utilities used by the
 * processor and by SDK consumers validating incoming signatures.
 */
import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

import { QUEUES } from '../../../jobs/jobs.module';
import { WebhookEndpointService } from '../webhook-endpoints/webhook-endpoint.service';
import type {
  WebhookJobPayload,
  WebhookEventEnvelope,
} from './dto/webhook-job.dto';

/** Current API version string embedded in every event envelope */
const API_VERSION = '2026-08-10';

@Injectable()
export class WebhookDispatchService {
  private readonly logger = new Logger(WebhookDispatchService.name);

  constructor(
    @InjectQueue(QUEUES.WEBHOOKS)
    private readonly webhookQueue: Queue<WebhookJobPayload>,
    private readonly endpointService: WebhookEndpointService,
  ) {}

  // ─── Main dispatch entrypoint ─────────────────────────────────────────────

  /**
   * Find all active endpoints subscribed to `eventType` for `tenantId`,
   * build the event envelope, and enqueue one Bull job per endpoint.
   */
  async dispatch(
    eventType: string,
    tenantId: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    const endpoints = await this.endpointService.findActiveEndpointsForEvent(
      tenantId,
      eventType,
    );

    if (endpoints.length === 0) return;

    const envelope: WebhookEventEnvelope = {
      id: `evt_${uuidv4().replace(/-/g, '')}`,
      type: eventType,
      tenantId,
      timestamp: new Date().toISOString(),
      apiVersion: API_VERSION,
      data,
    };

    const jobs = endpoints.map((ep) => {
      const deliveryId = uuidv4();
      const payload: WebhookJobPayload = {
        endpointId: ep.id,
        tenantId,
        signingSecretHash: ep.signingSecretHash,
        eventType,
        deliveryId,
        payload: envelope,
        attemptNumber: 1,
        customHeaders: ep.headers,
        url: ep.url,
        timeoutSeconds: ep.timeoutSeconds,
        maxRetries: ep.maxRetries,
      };

      return {
        name: 'deliver',
        data: payload,
        opts: {
          jobId: `webhook:${deliveryId}`,
          attempts: ep.maxRetries + 1,
          backoff: {
            type: 'exponential' as const,
            delay: 60_000, // 1 min base → 1m, 2m, 4m, 8m, 16m
          },
          removeOnComplete: 200,
          removeOnFail: 1000,
        },
      };
    });

    await this.webhookQueue.addBulk(jobs);

    this.logger.log(
      `Dispatched ${jobs.length} webhook job(s) for event "${eventType}" (tenant: ${tenantId})`,
    );
  }

  /**
   * Enqueue a single test ping delivery for a specific endpoint.
   * Used by WebhookEndpointController POST /:id/test.
   */
  async dispatchTestPing(
    tenantId: string,
    endpointId: string,
    url: string,
    signingSecretHash: string,
    customHeaders: Record<string, string>,
    timeoutSeconds: number,
  ): Promise<string> {
    const deliveryId = uuidv4();

    const envelope: WebhookEventEnvelope = {
      id: `evt_${uuidv4().replace(/-/g, '')}`,
      type: 'ping',
      tenantId,
      timestamp: new Date().toISOString(),
      apiVersion: API_VERSION,
      data: { message: 'Webhook endpoint test ping from Selligent' },
    };

    const jobPayload: WebhookJobPayload = {
      endpointId,
      tenantId,
      signingSecretHash,
      eventType: 'ping',
      deliveryId,
      payload: envelope,
      attemptNumber: 1,
      customHeaders,
      url,
      timeoutSeconds,
      maxRetries: 0, // no retries for test pings
    };

    await this.webhookQueue.add('deliver', jobPayload, {
      jobId: `webhook:ping:${deliveryId}`,
      attempts: 1,
      removeOnComplete: 50,
      removeOnFail: 100,
    });

    this.logger.log(`Test ping queued for endpoint ${endpointId}`);
    return deliveryId;
  }

  // ─── HMAC signing utilities ───────────────────────────────────────────────

  /**
   * Sign a webhook payload using HMAC-SHA256 (Stripe-style).
   *
   * Signature format: `t={unixTimestamp},v1={hex}`
   * Signed string:    `{timestamp}.{jsonBody}`
   *
   * @param body     The serialised JSON string that will be sent as the request body
   * @param secret   The raw (un-hashed) signing secret (whsec_...)
   * @param timestamp Unix timestamp in seconds (defaults to now)
   */
  sign(
    body: string,
    secret: string,
    timestamp = Math.floor(Date.now() / 1000),
  ): string {
    const signedString = `${timestamp}.${body}`;
    const hmac = crypto
      .createHmac('sha256', secret)
      .update(signedString)
      .digest('hex');
    return `t=${timestamp},v1=${hmac}`;
  }

  /**
   * Verify a webhook signature header received by the consumer.
   *
   * @param body              Raw request body string
   * @param signatureHeader   Value of the X-Selligent-Signature header
   * @param secret            The raw signing secret (whsec_...)
   * @param toleranceSeconds  Maximum age of the signature in seconds (default: 300)
   */
  verifySignature(
    body: string,
    signatureHeader: string,
    secret: string,
    toleranceSeconds = 300,
  ): boolean {
    try {
      const parts = signatureHeader.split(',');
      const tPart = parts.find((p) => p.startsWith('t='));
      const v1Part = parts.find((p) => p.startsWith('v1='));
      if (!tPart || !v1Part) return false;

      const timestamp = parseInt(tPart.slice(2), 10);
      const receivedSig = v1Part.slice(3);

      // Replay attack protection
      const now = Math.floor(Date.now() / 1000);
      if (Math.abs(now - timestamp) > toleranceSeconds) return false;

      const signedString = `${timestamp}.${body}`;
      const expectedSig = crypto
        .createHmac('sha256', secret)
        .update(signedString)
        .digest('hex');

      // Constant-time comparison prevents timing attacks
      return crypto.timingSafeEqual(
        Buffer.from(receivedSig, 'hex'),
        Buffer.from(expectedSig, 'hex'),
      );
    } catch {
      return false;
    }
  }
}
