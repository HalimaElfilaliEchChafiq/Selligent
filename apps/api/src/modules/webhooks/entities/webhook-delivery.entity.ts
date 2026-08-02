import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';
import { WebhookEndpoint } from './webhook-endpoint.entity';

export enum WebhookDeliveryStatus {
  PENDING = 'pending',
  SUCCESS = 'success',
  FAILED = 'failed',
  RETRYING = 'retrying',
}

/**
 * WebhookDelivery entity — immutable delivery attempt records for webhooks.
 * Append-only: NO soft delete, NO updatedAt.
 * Tracks request/response payloads for debugging and retry management.
 */
@Entity('webhook_deliveries')
@Index('idx_webhook_deliveries_tenant_id', ['tenantId'])
@Index('idx_webhook_deliveries_endpoint_id', ['endpointId'])
@Index('idx_webhook_deliveries_status', ['status'])
@Index('idx_webhook_deliveries_event_type', ['eventType'])
@Index('idx_webhook_deliveries_created_at', ['createdAt'])
export class WebhookDelivery {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  @Index('idx_webhook_deliveries_tenant_id_fk')
  tenantId!: string;

  @Column({ name: 'endpoint_id', type: 'uuid' })
  @Index('idx_webhook_deliveries_endpoint_id_fk')
  endpointId!: string;

  @Column({ name: 'event_type', type: 'varchar', length: 100 })
  eventType!: string;

  @Column({ name: 'event_id', type: 'uuid', nullable: true })
  @Index('idx_webhook_deliveries_event_id')
  eventId!: string | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: WebhookDeliveryStatus,
    default: WebhookDeliveryStatus.PENDING,
  })
  status!: WebhookDeliveryStatus;

  @Column({ name: 'attempt_number', type: 'integer', default: 1 })
  attemptNumber!: number;

  @Column({ name: 'request_payload', type: 'jsonb' })
  requestPayload!: Record<string, unknown>;

  @Column({ name: 'request_headers', type: 'jsonb', default: {} })
  requestHeaders!: Record<string, string>;

  @Column({ name: 'response_status_code', type: 'integer', nullable: true })
  responseStatusCode!: number | null;

  @Column({ name: 'response_body', type: 'text', nullable: true })
  responseBody!: string | null;

  @Column({ name: 'response_time_ms', type: 'integer', nullable: true })
  responseTimeMs!: number | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage!: string | null;

  @Column({ name: 'next_retry_at', type: 'timestamptz', nullable: true })
  nextRetryAt!: Date | null;

  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  deliveredAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  // ── Relations ──────────────────────────────────────────────────────────────
  @ManyToOne(() => WebhookEndpoint, (endpoint) => endpoint.deliveries, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'endpoint_id' })
  endpoint!: WebhookEndpoint;
}
