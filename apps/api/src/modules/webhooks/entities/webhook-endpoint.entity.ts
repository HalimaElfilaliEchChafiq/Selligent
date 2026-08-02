import { Entity, Column, Index, OneToMany } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

export enum WebhookStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  FAILING = 'failing',
}

/**
 * WebhookEndpoint entity — registered webhook URLs that receive event notifications.
 * Signing secret is stored hashed; used for HMAC-SHA256 request signing.
 */
@Entity('webhook_endpoints')
@Index('idx_webhook_endpoints_tenant_id', ['tenantId'])
@Index('idx_webhook_endpoints_status', ['status'])
export class WebhookEndpoint extends BaseEntity {
  @Column({ name: 'url', type: 'text' })
  url!: string;

  @Column({ name: 'description', type: 'varchar', length: 500, nullable: true })
  description!: string | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: WebhookStatus,
    default: WebhookStatus.ACTIVE,
  })
  status!: WebhookStatus;

  @Column({ name: 'signing_secret_hash', type: 'varchar', length: 255 })
  signingSecretHash!: string;

  @Column({ name: 'events', type: 'jsonb', default: [] })
  events!: string[];

  @Column({ name: 'headers', type: 'jsonb', default: {} })
  headers!: Record<string, string>;

  @Column({ name: 'timeout_seconds', type: 'integer', default: 30 })
  timeoutSeconds!: number;

  @Column({ name: 'max_retries', type: 'integer', default: 3 })
  maxRetries!: number;

  @Column({ name: 'retry_delay_seconds', type: 'integer', default: 60 })
  retryDelaySeconds!: number;

  @Column({ name: 'success_count', type: 'integer', default: 0 })
  successCount!: number;

  @Column({ name: 'failure_count', type: 'integer', default: 0 })
  failureCount!: number;

  @Column({ name: 'last_triggered_at', type: 'timestamptz', nullable: true })
  lastTriggeredAt!: Date | null;

  @Column({ name: 'last_error_at', type: 'timestamptz', nullable: true })
  lastErrorAt!: Date | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  // ── Relations ──────────────────────────────────────────────────────────────
  @OneToMany('WebhookDelivery', 'endpoint')
  deliveries!: unknown[];
}
