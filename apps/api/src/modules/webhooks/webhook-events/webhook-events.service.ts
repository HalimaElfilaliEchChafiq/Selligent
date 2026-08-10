/**
 * WebhookEventsService — bridges NestJS internal EventEmitter2 events
 * to the outgoing webhook delivery system.
 *
 * For each supported webhook event type, this service listens for the
 * corresponding internal domain event and calls WebhookDispatchService.dispatch()
 * to fan-out the event to all subscribed webhook endpoints.
 *
 * Supported webhook events:
 *   prospect.created       → fired when a new prospect is created
 *   prospect.updated       → fired when a prospect is updated
 *   conversation.started   → fired when a new conversation is opened
 *   conversation.closed    → fired when a conversation is resolved/closed
 *   quote.created          → fired when a quote is generated
 *   quote.accepted         → fired when a quote is accepted by the customer
 *   appointment.booked     → fired when an appointment is scheduled
 *
 * To emit an event from a feature module, inject EventEmitter2 and call:
 *   this.eventEmitter.emit('prospect.created', { tenantId, data: { ... } });
 */
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { WebhookDispatchService } from '../webhook-dispatch/webhook-dispatch.service';

/** Base shape for all internal domain events */
interface DomainEvent {
  tenantId: string;
  data: Record<string, unknown>;
}

@Injectable()
export class WebhookEventsService {
  private readonly logger = new Logger(WebhookEventsService.name);

  constructor(private readonly dispatchService: WebhookDispatchService) {}

  // ── Prospect events ────────────────────────────────────────────────────────

  @OnEvent('prospect.created', { async: true })
  async onProspectCreated(event: DomainEvent): Promise<void> {
    await this.forward('prospect.created', event);
  }

  @OnEvent('prospect.updated', { async: true })
  async onProspectUpdated(event: DomainEvent): Promise<void> {
    await this.forward('prospect.updated', event);
  }

  // ── Conversation events ────────────────────────────────────────────────────

  @OnEvent('conversation.started', { async: true })
  async onConversationStarted(event: DomainEvent): Promise<void> {
    await this.forward('conversation.started', event);
  }

  @OnEvent('conversation.closed', { async: true })
  async onConversationClosed(event: DomainEvent): Promise<void> {
    await this.forward('conversation.closed', event);
  }

  // ── Quote events ───────────────────────────────────────────────────────────

  @OnEvent('quote.created', { async: true })
  async onQuoteCreated(event: DomainEvent): Promise<void> {
    await this.forward('quote.created', event);
  }

  @OnEvent('quote.accepted', { async: true })
  async onQuoteAccepted(event: DomainEvent): Promise<void> {
    await this.forward('quote.accepted', event);
  }

  // ── Appointment events ─────────────────────────────────────────────────────

  @OnEvent('appointment.booked', { async: true })
  async onAppointmentBooked(event: DomainEvent): Promise<void> {
    await this.forward('appointment.booked', event);
  }

  // ── Private helper ─────────────────────────────────────────────────────────

  private async forward(
    webhookEventType: string,
    event: DomainEvent,
  ): Promise<void> {
    try {
      await this.dispatchService.dispatch(
        webhookEventType,
        event.tenantId,
        event.data,
      );
    } catch (err) {
      // Errors here must NOT bubble up — we must never break the primary request
      // flow because of a webhook fan-out failure.
      this.logger.error(
        `Failed to dispatch webhook "${webhookEventType}": ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
}
