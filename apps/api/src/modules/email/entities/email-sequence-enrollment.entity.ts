import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

export enum EnrollmentStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  PAUSED = 'paused',
  EXITED = 'exited',
}

/**
 * EmailSequenceEnrollment entity — tracks which prospects are enrolled
 * in which email sequences and their current progress through the steps.
 */
@Entity('email_sequence_enrollments')
@Index('idx_email_seq_enrollments_tenant_id', ['tenantId'])
@Index('idx_email_seq_enrollments_sequence_id', ['sequenceId'])
@Index('idx_email_seq_enrollments_prospect_id', ['prospectId'])
@Index('idx_email_seq_enrollments_status', ['status'])
@Index('idx_email_seq_enrollments_next_step', ['nextStepScheduledAt'])
export class EmailSequenceEnrollment extends BaseEntity {
  @Column({ name: 'sequence_id', type: 'uuid' })
  sequenceId!: string;

  @Column({ name: 'prospect_id', type: 'uuid' })
  prospectId!: string;

  @Column({ name: 'current_step', type: 'integer', default: 0 })
  currentStep!: number;

  @Column({
    name: 'status',
    type: 'enum',
    enum: EnrollmentStatus,
    default: EnrollmentStatus.ACTIVE,
  })
  status!: EnrollmentStatus;

  @Column({ name: 'enrolled_at', type: 'timestamptz' })
  enrolledAt!: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt!: Date | null;

  @Column({ name: 'exit_reason', type: 'varchar', length: 255, nullable: true })
  exitReason!: string | null;

  @Column({ name: 'last_step_sent_at', type: 'timestamptz', nullable: true })
  lastStepSentAt!: Date | null;

  @Column({
    name: 'next_step_scheduled_at',
    type: 'timestamptz',
    nullable: true,
  })
  nextStepScheduledAt!: Date | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;
}
