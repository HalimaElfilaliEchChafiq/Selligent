import { Entity, Column, Index, BeforeInsert } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

/**
 * ApiKey entity — tenant-scoped API keys for programmatic access.
 *
 * Security model:
 *  - Raw key is generated and returned ONCE at creation time only.
 *  - Only the SHA-256 hash is persisted (one-way, irreversible).
 *  - keyPrefix stores the first 8 characters for display/identification.
 *
 * Key format: sk_live_{uuidv4_no_dashes}   (e.g. sk_live_a1b2c3d4e5f6...)
 */
@Entity('api_keys')
@Index('idx_api_keys_tenant_id', ['tenantId'])
@Index('idx_api_keys_key_hash', ['keyHash'], { unique: true })
@Index('idx_api_keys_is_active', ['isActive'])
export class ApiKey extends BaseEntity {
  /** Human-readable label set by the tenant user */
  @Column({ name: 'name', type: 'varchar', length: 255 })
  name!: string;

  /** First 8 characters of the raw key, safe to display in the UI */
  @Column({ name: 'key_prefix', type: 'varchar', length: 16 })
  keyPrefix!: string;

  /** SHA-256(rawKey) stored as a 64-char hex string — never expose this */
  @Column({ name: 'key_hash', type: 'varchar', length: 64, unique: true })
  keyHash!: string;

  /**
   * Permission scopes granted to this key.
   * e.g. ['read:prospects', 'write:conversations', 'webhooks:manage']
   */
  @Column({ name: 'scopes', type: 'jsonb', default: [] })
  scopes!: string[];

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  /** Optional expiry date (null = never expires) */
  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt!: Date | null;

  /** Updated on every successful API call (async, non-blocking) */
  @Column({ name: 'last_used_at', type: 'timestamptz', nullable: true })
  lastUsedAt!: Date | null;

  /**
   * Per-key rate limit (requests per minute).
   * null = use the global tenant default from ThrottlerModule.
   */
  @Column({ name: 'rate_limit_per_minute', type: 'integer', nullable: true })
  rateLimitPerMinute!: number | null;

  /** Running count of total API calls made with this key */
  @Column({ name: 'request_count', type: 'bigint', default: 0 })
  requestCount!: string; // bigint comes back as string from pg driver

  /** Optional description / usage notes */
  @Column({ name: 'description', type: 'varchar', length: 500, nullable: true })
  description!: string | null;
}
