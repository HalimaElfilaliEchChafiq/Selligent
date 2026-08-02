import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';

export enum CrmProvider {
  HUBSPOT = 'hubspot',
  SALESFORCE = 'salesforce',
  ZOHO = 'zoho',
  DYNAMICS365 = 'dynamics365',
  PIPEDRIVE = 'pipedrive',
  ODOO = 'odoo',
}

export enum CrmConnectionStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  PENDING = 'pending',
}

/**
 * CrmConnection entity — OAuth-based CRM provider connections.
 * Sensitive tokens are stored encrypted; decryption happens at the service layer.
 */
@Entity('crm_connections')
@Index('idx_crm_connections_tenant_id', ['tenantId'])
@Index('idx_crm_connections_provider', ['provider'])
@Index('idx_crm_connections_status', ['status'])
export class CrmConnection extends BaseEntity {
  @Column({ name: 'connected_by_id', type: 'uuid', nullable: true })
  @Index('idx_crm_connections_connected_by_id')
  connectedById!: string | null;

  @Column({
    name: 'provider',
    type: 'enum',
    enum: CrmProvider,
  })
  provider!: CrmProvider;

  @Column({ name: 'instance_url', type: 'text', nullable: true })
  instanceUrl!: string | null;

  @Column({
    name: 'external_account_id',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  externalAccountId!: string | null;

  @Column({ name: 'access_token_encrypted', type: 'text', nullable: true })
  accessTokenEncrypted!: string | null;

  @Column({ name: 'refresh_token_encrypted', type: 'text', nullable: true })
  refreshTokenEncrypted!: string | null;

  @Column({ name: 'token_expires_at', type: 'timestamptz', nullable: true })
  tokenExpiresAt!: Date | null;

  @Column({ name: 'scopes', type: 'text', array: true, default: [] })
  scopes!: string[];

  @Column({
    name: 'status',
    type: 'enum',
    enum: CrmConnectionStatus,
    default: CrmConnectionStatus.PENDING,
  })
  status!: CrmConnectionStatus;

  @Column({ name: 'last_sync_at', type: 'timestamptz', nullable: true })
  lastSyncAt!: Date | null;

  @Column({ name: 'sync_enabled', type: 'boolean', default: true })
  syncEnabled!: boolean;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage!: string | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  // ── Relations ──────────────────────────────────────────────────────────────
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'connected_by_id' })
  connectedBy!: User | null;
}
