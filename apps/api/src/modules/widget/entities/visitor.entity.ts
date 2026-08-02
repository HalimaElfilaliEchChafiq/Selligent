import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Prospect } from '../../prospects/entities/prospect.entity';

/**
 * Visitor entity — anonymous widget visitors before they are identified as prospects.
 * Once identified, visitor is linked to a Prospect via prospect_id.
 */
@Entity('visitors')
@Index('idx_visitors_tenant_id', ['tenantId'])
@Index('idx_visitors_fingerprint', ['fingerprint'])
@Index('idx_visitors_prospect_id', ['prospectId'])
@Index('idx_visitors_last_seen_at', ['lastSeenAt'])
export class Visitor extends BaseEntity {
  @Column({ name: 'fingerprint', type: 'varchar', length: 255, nullable: true })
  fingerprint!: string | null;

  @Column({ name: 'prospect_id', type: 'uuid', nullable: true })
  @Index('idx_visitors_prospect_id_fk')
  prospectId!: string | null;

  @Column({ name: 'session_id', type: 'varchar', length: 255, nullable: true })
  @Index('idx_visitors_session_id')
  sessionId!: string | null;

  @Column({ name: 'ip_address', type: 'varchar', length: 45, nullable: true })
  ipAddress!: string | null;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent!: string | null;

  @Column({ name: 'country', type: 'varchar', length: 100, nullable: true })
  country!: string | null;

  @Column({ name: 'city', type: 'varchar', length: 100, nullable: true })
  city!: string | null;

  @Column({ name: 'language', type: 'varchar', length: 10, nullable: true })
  language!: string | null;

  @Column({ name: 'referrer_url', type: 'text', nullable: true })
  referrerUrl!: string | null;

  @Column({ name: 'landing_page', type: 'text', nullable: true })
  landingPage!: string | null;

  @Column({ name: 'utm_source', type: 'varchar', length: 255, nullable: true })
  utmSource!: string | null;

  @Column({ name: 'utm_medium', type: 'varchar', length: 255, nullable: true })
  utmMedium!: string | null;

  @Column({
    name: 'utm_campaign',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  utmCampaign!: string | null;

  @Column({ name: 'visit_count', type: 'integer', default: 1 })
  visitCount!: number;

  @Column({ name: 'last_seen_at', type: 'timestamptz' })
  lastSeenAt!: Date;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  // ── Relations ──────────────────────────────────────────────────────────────
  @ManyToOne(() => Prospect, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'prospect_id' })
  prospect!: Prospect | null;
}
