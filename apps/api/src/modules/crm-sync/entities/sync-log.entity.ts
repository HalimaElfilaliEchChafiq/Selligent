import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';
import { CrmConnection } from './crm-connection.entity';

export enum SyncDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
  BIDIRECTIONAL = 'bidirectional',
}

export enum SyncStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  PARTIAL = 'partial',
}

export enum SyncEntityType {
  PROSPECT = 'prospect',
  CONTACT = 'contact',
  DEAL = 'deal',
  OPPORTUNITY = 'opportunity',
  ACTIVITY = 'activity',
  COMPANY = 'company',
}

/**
 * SyncLog entity — append-only audit trail of CRM sync operations.
 * NO soft delete, NO updatedAt — immutable record of sync history.
 */
@Entity('sync_logs')
@Index('idx_sync_logs_tenant_id', ['tenantId'])
@Index('idx_sync_logs_connection_id', ['connectionId'])
@Index('idx_sync_logs_status', ['status'])
@Index('idx_sync_logs_created_at', ['createdAt'])
export class SyncLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  @Index('idx_sync_logs_tenant_id_fk')
  tenantId!: string;

  @Column({ name: 'connection_id', type: 'uuid' })
  @Index('idx_sync_logs_connection_id_fk')
  connectionId!: string;

  @Column({
    name: 'direction',
    type: 'enum',
    enum: SyncDirection,
  })
  direction!: SyncDirection;

  @Column({
    name: 'entity_type',
    type: 'enum',
    enum: SyncEntityType,
  })
  entityType!: SyncEntityType;

  @Column({
    name: 'status',
    type: 'enum',
    enum: SyncStatus,
    default: SyncStatus.PENDING,
  })
  status!: SyncStatus;

  @Column({ name: 'records_processed', type: 'integer', default: 0 })
  recordsProcessed!: number;

  @Column({ name: 'records_created', type: 'integer', default: 0 })
  recordsCreated!: number;

  @Column({ name: 'records_updated', type: 'integer', default: 0 })
  recordsUpdated!: number;

  @Column({ name: 'records_failed', type: 'integer', default: 0 })
  recordsFailed!: number;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt!: Date | null;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt!: Date | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage!: string | null;

  @Column({ name: 'error_details', type: 'jsonb', nullable: true })
  errorDetails!: Record<string, unknown> | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  // ── Relations ──────────────────────────────────────────────────────────────
  @ManyToOne(() => CrmConnection, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'connection_id' })
  connection!: CrmConnection;
}
