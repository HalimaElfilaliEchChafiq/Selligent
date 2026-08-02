import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';

export enum ApiKeyStatus {
  ACTIVE = 'active',
  REVOKED = 'revoked',
  EXPIRED = 'expired',
}

export enum ApiKeyScope {
  READ = 'read',
  WRITE = 'write',
  ADMIN = 'admin',
  WEBHOOK = 'webhook',
  WIDGET = 'widget',
}

/**
 * ApiKey entity — programmatic API access keys.
 * The raw key is shown ONCE at creation; only a bcrypt hash is stored.
 * Keys are scoped to control what the API key can access.
 */
@Entity('api_keys')
@Index('idx_api_keys_tenant_id', ['tenantId'])
@Index('idx_api_keys_key_hash', ['keyHash'])
@Index('idx_api_keys_status', ['status'])
export class ApiKey extends BaseEntity {
  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  @Index('idx_api_keys_created_by_id')
  createdById!: string | null;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'key_prefix', type: 'varchar', length: 10 })
  keyPrefix!: string;

  @Column({ name: 'key_hash', type: 'varchar', length: 255 })
  @Index('idx_api_keys_key_hash_unique', { unique: true })
  keyHash!: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: ApiKeyStatus,
    default: ApiKeyStatus.ACTIVE,
  })
  status!: ApiKeyStatus;

  @Column({ name: 'scopes', type: 'jsonb', default: [] })
  scopes!: ApiKeyScope[];

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt!: Date | null;

  @Column({ name: 'last_used_at', type: 'timestamptz', nullable: true })
  lastUsedAt!: Date | null;

  @Column({ name: 'last_used_ip', type: 'varchar', length: 45, nullable: true })
  lastUsedIp!: string | null;

  @Column({ name: 'usage_count', type: 'integer', default: 0 })
  usageCount!: number;

  @Column({ name: 'allowed_ips', type: 'jsonb', default: [] })
  allowedIps!: string[];

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;

  @Column({ name: 'revoked_by_id', type: 'uuid', nullable: true })
  revokedById!: string | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  // ── Relations ──────────────────────────────────────────────────────────────
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy!: User | null;
}
