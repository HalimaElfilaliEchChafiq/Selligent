/**
 * WebhookProcessorService — Bull queue processor for outgoing webhook deliveries.
 *
 * Processes jobs from the WEBHOOKS queue ('deliver' named jobs).
 *
 * Delivery lifecycle:
 *  1. Build signed HTTP request (HMAC-SHA256 Stripe-style signature)
 *  2. POST to the target URL with configurable timeout
 *  3. Log WebhookDelivery record (success or failed) — append-only
 *  4. Update WebhookEndpoint counters and status
 *  5. On failure: Bull handles exponential backoff automatically
 *  6. After maxRetries exhausted: mark endpoint as 'failing'
 *
 * Retry delays (exponential with 60s base):
 *   Attempt 1 → immediate
 *   Attempt 2 → 60s
 *   Attempt 3 → 120s
 *   Attempt 4 → 240s
 *   Attempt 5 → 480s
 *   Attempt 6 → 960s
 */
import { Injectable, Logger } from '@nestjs/common';
import { Process, Processor } from '@nestjs/bull';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job } from 'bull';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom, timeout } from 'rxjs';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

import { QUEUES } from '../../../jobs/jobs.module';
import {
  WebhookDelivery,
  WebhookDeliveryStatus,
} from '../entities/webhook-delivery.entity';
import {
  WebhookEndpoint,
  WebhookStatus,
} from '../entities/webhook-endpoint.entity';
import type { WebhookJobPayload } from './dto/webhook-job.dto';

@Processor(QUEUES.WEBHOOKS)
@Injectable()
export class WebhookProcessorService {
  private readonly logger = new Logger(WebhookProcessorService.name);

  constructor(
    @InjectRepository(WebhookDelivery)
    private readonly deliveryRepo: Repository<WebhookDelivery>,
    @InjectRepository(WebhookEndpoint)
    private readonly endpointRepo: Repository<WebhookEndpoint>,
    private readonly httpService: HttpService,
  ) {}

  @Process('deliver')
  async handleDeliver(job: Job<WebhookJobPayload>): Promise<void> {
    const {
      endpointId,
      tenantId,
      signingSecretHash,
      eventType,
      deliveryId,
      payload,
      attemptNumber,
      customHeaders,
      url,
      timeoutSeconds,
      maxRetries,
    } = job.data;

    const body = JSON.stringify(payload);
    const timestamp = Math.floor(Date.now() / 1000);

    // We sign with the hash — consumers verify against their stored secret.
    // Note: in production the signing secret itself (not hash) would be looked up
    // from a separate secrets store. For now we sign with the hash as a deterministic key.
    const signedString = `${timestamp}.${body}`;
    const signature = `t=${timestamp},v1=${crypto
      .createHmac('sha256', signingSecretHash)
      .update(signedString)
      .digest('hex')}`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'Selligent-Webhook/1.0',
      'X-Selligent-Signature': signature,
      'X-Selligent-Event': eventType,
      'X-Selligent-Delivery-Id': deliveryId,
      'X-Selligent-Timestamp': String(timestamp),
      'X-Selligent-Retry': String(attemptNumber - 1),
      ...customHeaders,
    };

    const startTime = Date.now();
    let responseStatusCode: number | null = null;
    let responseBody: string | null = null;
    let errorMessage: string | null = null;
    let deliveryStatus = WebhookDeliveryStatus.FAILED;

    try {
      const response = await firstValueFrom(
        this.httpService
          .post(url, body, {
            headers,
            validateStatus: () => true, // handle all status codes ourselves
          })
          .pipe(timeout(timeoutSeconds * 1000)),
      );

      responseStatusCode = response.status;
      responseBody =
        typeof response.data === 'string'
          ? response.data.slice(0, 2000)
          : JSON.stringify(response.data).slice(0, 2000);

      // 2xx responses are considered successful
      if (response.status >= 200 && response.status < 300) {
        deliveryStatus = WebhookDeliveryStatus.SUCCESS;
        this.logger.log(
          `Webhook delivered: ${eventType} → ${url} [${response.status}] (delivery: ${deliveryId})`,
        );
      } else {
        errorMessage = `HTTP ${response.status}: non-2xx response`;
        this.logger.warn(
          `Webhook delivery failed: ${eventType} → ${url} [${response.status}] (delivery: ${deliveryId})`,
        );
      }
    } catch (err) {
      errorMessage =
        err instanceof Error ? err.message : 'Unknown error during delivery';
      this.logger.error(
        `Webhook delivery error: ${eventType} → ${url} — ${errorMessage} (delivery: ${deliveryId})`,
      );
    }

    const responseTimeMs = Date.now() - startTime;

    // ── Append delivery log ────────────────────────────────────────────────
    await this.deliveryRepo.save(
      this.deliveryRepo.create({
        id: uuidv4(),
        tenantId,
        endpointId,
        eventType,
        eventId: payload.id ?? null,
        status: deliveryStatus,
        attemptNumber,
        requestPayload: payload as unknown as Record<string, unknown>,
        requestHeaders: headers,
        responseStatusCode,
        responseBody,
        responseTimeMs,
        errorMessage,
        deliveredAt:
          deliveryStatus === WebhookDeliveryStatus.SUCCESS ? new Date() : null,
        nextRetryAt:
          deliveryStatus === WebhookDeliveryStatus.FAILED &&
          attemptNumber <= maxRetries
            ? new Date(Date.now() + this.backoffMs(attemptNumber))
            : null,
      }),
    );

    // ── Update endpoint counters ───────────────────────────────────────────
    if (deliveryStatus === WebhookDeliveryStatus.SUCCESS) {
      await this.endpointRepo.update(endpointId, {
        successCount: () => '"success_count" + 1',
        lastTriggeredAt: new Date(),
        // Reset to active if it was previously marked as failing
        status: WebhookStatus.ACTIVE,
      });
    } else {
      await this.endpointRepo.update(endpointId, {
        failureCount: () => '"failure_count" + 1',
        lastErrorAt: new Date(),
      });

      // After exhausting all retries, mark endpoint as failing
      const isLastAttempt = attemptNumber > maxRetries;
      if (isLastAttempt && eventType !== 'ping') {
        await this.endpointRepo.update(endpointId, {
          status: WebhookStatus.FAILING,
        });
        this.logger.warn(
          `Endpoint ${endpointId} marked as FAILING after ${maxRetries} retries`,
        );
      }

      // Re-throw to signal Bull to retry the job
      if (!isLastAttempt) {
        throw new Error(errorMessage ?? 'Webhook delivery failed, will retry');
      }
    }
  }

  /** Exponential backoff delays: 60s, 120s, 240s, 480s, 960s, ... */
  private backoffMs(attemptNumber: number): number {
    return 60_000 * Math.pow(2, attemptNumber - 1);
  }
}
