/**
 * Event bus service.
 * Thin wrapper around EventEmitter2 for publishing domain events.
 * Services use this to decouple side-effects (emails, notifications, audit logs)
 * from core business logic.
 */
import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface DomainEvent {
  /** The event name (matches EventTypes constants) */
  type: string;
  /** ISO timestamp of when the event occurred */
  occurredAt: string;
  /** The tenant that owns this event */
  tenantId: string;
  /** Domain-specific payload */
  payload: Record<string, unknown>;
}

@Injectable()
export class EventBusService {
  private readonly logger = new Logger(EventBusService.name);

  constructor(private readonly eventEmitter: EventEmitter2) {}

  /**
   * Publishes a domain event to all registered listeners.
   * @param event - The domain event to publish
   */
  publish(event: DomainEvent): void {
    this.logger.debug(`Publishing event: ${event.type}`, {
      tenantId: event.tenantId,
    });
    this.eventEmitter.emit(event.type, event);
  }

  /**
   * Publishes multiple domain events in sequence.
   */
  publishAll(events: DomainEvent[]): void {
    events.forEach((e) => this.publish(e));
  }
}
