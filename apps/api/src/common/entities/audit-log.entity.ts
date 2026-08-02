import {
  Entity,
  Column,
  Index,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';

/**
 * AuditLog entity — immutable, append-only audit trail for all state-changing operations.
 * NEVER updated or soft-deleted — this is a compliance record.
 * Stores before/after JSONB values for full change history.
 *
 * @remarks
 * Use INSERT-only repository methods; never UPDATE or DELETE on this table.
 * Recommend a PostgreSQL rule: CREATE RULE no_update_audit_log AS ON UPDATE TO audit_logs DO INSTEAD NOTHING;
 */
@Entity('audit_logs')
@Index('idx_audit_logs_tenant_id', ['tenantId'])
@Index('idx_audit_logs_user_id', ['userId'])
@Index('idx_audit_logs_resource', ['resourceType', 'resourceId'])
@Index('idx_audit_logs_action', ['action'])
@Index('idx_audit_logs_created_at', ['createdAt'])
@Index('idx_audit_logs_tenant_resource', [
  'tenantId',
  'resourceType',
  'resourceId',
])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true })
  @Index('idx_audit_logs_tenant_id_fk')
  tenantId!: string | null;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  @Index('idx_audit_logs_user_id_fk')
  userId!: string | null;

  @Column({ name: 'action', type: 'varchar', length: 100 })
  action!: string;

  @Column({ name: 'resource_type', type: 'varchar', length: 100 })
  resourceType!: string;

  @Column({ name: 'resource_id', type: 'uuid', nullable: true })
  resourceId!: string | null;

  @Column({ name: 'old_values', type: 'jsonb', nullable: true })
  oldValues!: Record<string, unknown> | null;

  @Column({ name: 'new_values', type: 'jsonb', nullable: true })
  newValues!: Record<string, unknown> | null;

  @Column({ name: 'ip_address', type: 'inet', nullable: true })
  ipAddress!: string | null;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent!: string | null;

  @Column({ name: 'request_id', type: 'varchar', length: 255, nullable: true })
  @Index('idx_audit_logs_request_id')
  requestId!: string | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
