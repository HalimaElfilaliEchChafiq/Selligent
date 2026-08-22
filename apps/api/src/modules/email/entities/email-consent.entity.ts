import { Entity, Column, Index, CreateDateColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

export enum ConsentType {
  OPT_IN = 'opt_in',
  OPT_OUT = 'opt_out',
  UNSUBSCRIBED = 'unsubscribed',
}

export enum ConsentSource {
  FORM = 'form',
  API = 'api',
  IMPORT = 'import',
  UNSUBSCRIBE_LINK = 'unsubscribe_link',
  BOUNCE = 'bounce',
  COMPLAINT = 'complaint',
  MANUAL = 'manual',
}

/**
 * EmailConsent entity — tracks per-prospect email consent for GDPR/CAN-SPAM compliance.
 * Every consent change is recorded as a new row for full audit trail.
 */
@Entity('email_consents')
@Index('idx_email_consents_tenant_id', ['tenantId'])
@Index('idx_email_consents_prospect_id', ['prospectId'])
@Index('idx_email_consents_email', ['email'])
export class EmailConsent extends BaseEntity {
  @Column({ name: 'prospect_id', type: 'uuid' })
  @Index('idx_email_consents_prospect_id_fk')
  prospectId!: string;

  @Column({ name: 'email', type: 'varchar', length: 255 })
  email!: string;

  @Column({
    name: 'consent_type',
    type: 'enum',
    enum: ConsentType,
  })
  consentType!: ConsentType;

  @Column({
    name: 'source',
    type: 'enum',
    enum: ConsentSource,
  })
  source!: ConsentSource;

  @Column({ name: 'ip_address', type: 'varchar', length: 45, nullable: true })
  ipAddress!: string | null;

  @Column({ name: 'consented_at', type: 'timestamptz' })
  consentedAt!: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;
}
