import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';

export enum EmailEventType {
  SENT = 'sent',
  DELIVERED = 'delivered',
  OPENED = 'opened',
  CLICKED = 'clicked',
  BOUNCED = 'bounced',
  COMPLAINED = 'complained',
  UNSUBSCRIBED = 'unsubscribed',
  FAILED = 'failed',
}

export enum EmailBounceType {
  HARD = 'hard',
  SOFT = 'soft',
}

/**
 * EmailEvent entity — immutable tracking events for sent emails.
 * Append-only: NO soft delete, NO updatedAt.
 * Used for email analytics (open rates, click-through rates, bounces).
 */
@Entity('email_events')
@Index('idx_email_events_tenant_id', ['tenantId'])
@Index('idx_email_events_prospect_id', ['prospectId'])
@Index('idx_email_events_template_id', ['templateId'])
@Index('idx_email_events_type', ['type'])
@Index('idx_email_events_created_at', ['createdAt'])
export class EmailEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  @Index('idx_email_events_tenant_id_fk')
  tenantId!: string;

  @Column({ name: 'prospect_id', type: 'uuid', nullable: true })
  @Index('idx_email_events_prospect_id_fk')
  prospectId!: string | null;

  @Column({ name: 'template_id', type: 'uuid', nullable: true })
  @Index('idx_email_events_template_id_fk')
  templateId!: string | null;

  @Column({ name: 'sequence_id', type: 'uuid', nullable: true })
  @Index('idx_email_events_sequence_id')
  sequenceId!: string | null;

  @Column({ name: 'recipient_email', type: 'varchar', length: 255 })
  recipientEmail!: string;

  @Column({
    name: 'type',
    type: 'enum',
    enum: EmailEventType,
  })
  type!: EmailEventType;

  @Column({ name: 'message_id', type: 'varchar', length: 500, nullable: true })
  @Index('idx_email_events_message_id')
  messageId!: string | null;

  @Column({ name: 'subject', type: 'varchar', length: 500, nullable: true })
  subject!: string | null;

  @Column({ name: 'ip_address', type: 'varchar', length: 45, nullable: true })
  ipAddress!: string | null;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent!: string | null;

  @Column({ name: 'clicked_url', type: 'text', nullable: true })
  clickedUrl!: string | null;

  @Column({
    name: 'bounce_type',
    type: 'enum',
    enum: EmailBounceType,
    nullable: true,
  })
  bounceType!: EmailBounceType | null;

  @Column({ name: 'bounce_reason', type: 'text', nullable: true })
  bounceReason!: string | null;

  @Column({ name: 'provider', type: 'varchar', length: 50, nullable: true })
  provider!: string | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
