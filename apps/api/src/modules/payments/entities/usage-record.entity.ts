/**
 * UsageRecord entity — daily usage snapshots per tenant.
 *
 * One row per (tenant_id, date) pair. Upserted by UsageMeterService whenever
 * a metered action occurs. Enables both real-time limit checking and historical
 * usage reporting.
 *
 * Tracked metrics (all nullable — only populated for active features):
 *  conversations      — new conversations started (monthly rolling window)
 *  ai_tokens          — AI tokens consumed (prompt + completion)
 *  storage_bytes      — file/document storage used (cumulative, not daily delta)
 *  users              — active user count (snapshot, not delta)
 *  emails_sent        — outbound emails via email channel
 *  sms_sent           — outbound SMS via Twilio
 *  api_calls          — authenticated API requests
 */
import {
  Entity,
  Column,
  Index,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('usage_records')
@Index('idx_usage_records_tenant_date', ['tenantId', 'date'], { unique: true })
@Index('idx_usage_records_tenant_id', ['tenantId'])
export class UsageRecord {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  @Index('idx_usage_records_tenant_id_fk')
  tenantId!: string;

  /** Billing/reporting date (UTC date, no time component) */
  @Column({ name: 'date', type: 'date' })
  date!: string; // stored as 'YYYY-MM-DD'

  /** Number of new conversations started on this date */
  @Column({ name: 'conversations', type: 'integer', default: 0 })
  conversations!: number;

  /** AI tokens consumed (prompt + completion) on this date */
  @Column({ name: 'ai_tokens', type: 'bigint', default: 0 })
  aiTokens!: number;

  /** Total storage in bytes (cumulative snapshot, replaced not incremented) */
  @Column({ name: 'storage_bytes', type: 'bigint', default: 0 })
  storageBytes!: number;

  /** Active user count (snapshot as of this date) */
  @Column({ name: 'users', type: 'integer', default: 0 })
  users!: number;

  /** Outbound emails sent via the email channel on this date */
  @Column({ name: 'emails_sent', type: 'integer', default: 0 })
  emailsSent!: number;

  /** Outbound SMS sent via Twilio on this date */
  @Column({ name: 'sms_sent', type: 'integer', default: 0 })
  smsSent!: number;

  /** Authenticated API calls made on this date */
  @Column({ name: 'api_calls', type: 'integer', default: 0 })
  apiCalls!: number;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
