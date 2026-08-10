/**
 * WebhooksModule — full public API infrastructure module.
 *
 * Provides:
 *   - API key management (create / list / revoke / delete)
 *   - Webhook endpoint management (register / update / delete / rotate-secret)
 *   - Webhook delivery queue processing (Bull WEBHOOKS queue)
 *   - Internal event listeners → outgoing webhook fan-out
 *   - HMAC signing / verification utility
 *
 * Exports:
 *   - WebhookDispatchService (for use by other feature modules)
 *   - ApiKeyService          (for use by ApiKeyGuard in other modules)
 *   - ApiKeyGuard            (for use on API-key-authenticated routes)
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { HttpModule } from '@nestjs/axios';

import { QUEUES } from '../../jobs/jobs.module';

// ── Entities ──────────────────────────────────────────────────────────────────
import { ApiKey } from './entities/api-key.entity';
import { WebhookEndpoint } from './entities/webhook-endpoint.entity';
import { WebhookDelivery } from './entities/webhook-delivery.entity';

// ── API Keys ──────────────────────────────────────────────────────────────────
import { ApiKeyService } from './api-keys/api-key.service';
import { ApiKeyController } from './api-keys/api-key.controller';
import { ApiKeyGuard } from './api-keys/api-key.guard';

// ── Webhook Endpoints ─────────────────────────────────────────────────────────
import { WebhookEndpointService } from './webhook-endpoints/webhook-endpoint.service';
import { WebhookEndpointController } from './webhook-endpoints/webhook-endpoint.controller';

// ── Webhook Dispatch (queue) ──────────────────────────────────────────────────
import { WebhookDispatchService } from './webhook-dispatch/webhook-dispatch.service';
import { WebhookProcessorService } from './webhook-dispatch/webhook-processor.service';

// ── Webhook Events (internal listeners) ──────────────────────────────────────
import { WebhookEventsService } from './webhook-events/webhook-events.service';

@Module({
  imports: [
    // Entities
    TypeOrmModule.forFeature([ApiKey, WebhookEndpoint, WebhookDelivery]),

    // BullMQ queue (already registered globally in JobsModule — this just injects it)
    BullModule.registerQueue({ name: QUEUES.WEBHOOKS }),

    // HTTP client for outgoing webhook delivery
    HttpModule.register({
      timeout: 35_000, // slightly above the max endpoint timeout (30s)
      maxRedirects: 3,
    }),
  ],
  controllers: [ApiKeyController, WebhookEndpointController],
  providers: [
    // API key management
    ApiKeyService,
    ApiKeyGuard,

    // Webhook endpoint management
    WebhookEndpointService,

    // Delivery system
    WebhookDispatchService,
    WebhookProcessorService,

    // Event bridge
    WebhookEventsService,
  ],
  exports: [
    // Feature modules that fire webhook events need this
    WebhookDispatchService,
    // Routes that accept API key auth need this
    ApiKeyService,
    ApiKeyGuard,
  ],
})
export class WebhooksModule {}
