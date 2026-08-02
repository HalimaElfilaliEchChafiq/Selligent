import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { EmailTemplate } from './email-template.entity';

export enum EmailSequenceStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  ARCHIVED = 'archived',
}

export enum EmailSequenceTrigger {
  PROSPECT_CREATED = 'prospect_created',
  PROSPECT_QUALIFIED = 'prospect_qualified',
  QUOTE_SENT = 'quote_sent',
  QUOTE_VIEWED = 'quote_viewed',
  MANUAL = 'manual',
  APPOINTMENT_BOOKED = 'appointment_booked',
  APPOINTMENT_REMINDER = 'appointment_reminder',
}

export interface EmailSequenceStep {
  order?: number;
  templateId?: string;
  delayDays?: number;
  delayHours?: number;
  subject?: string;
  condition?: string;
}

/**
 * EmailSequence entity — automated multi-step email drip campaigns.
 * Each sequence has ordered steps with delay intervals and trigger conditions.
 */
@Entity('email_sequences')
@Index('idx_email_sequences_tenant_id', ['tenantId'])
@Index('idx_email_sequences_status', ['status'])
@Index('idx_email_sequences_trigger', ['trigger'])
export class EmailSequence extends BaseEntity {
  @Column({ name: 'name', type: 'varchar', length: 255 })
  name!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: EmailSequenceStatus,
    default: EmailSequenceStatus.DRAFT,
  })
  status!: EmailSequenceStatus;

  @Column({
    name: 'trigger',
    type: 'enum',
    enum: EmailSequenceTrigger,
    default: EmailSequenceTrigger.MANUAL,
  })
  trigger!: EmailSequenceTrigger;

  @Column({ name: 'steps', type: 'jsonb', default: [] })
  steps!: EmailSequenceStep[];

  @Column({ name: 'exit_conditions', type: 'jsonb', default: [] })
  exitConditions!: string[];

  @Column({ name: 'total_enrolled', type: 'integer', default: 0 })
  totalEnrolled!: number;

  @Column({ name: 'total_completed', type: 'integer', default: 0 })
  totalCompleted!: number;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  @Index('idx_email_sequences_created_by_id')
  createdById!: string | null;
}
