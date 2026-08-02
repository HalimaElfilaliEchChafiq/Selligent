import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Prospect } from '../../prospects/entities/prospect.entity';
import { User } from '../../users/entities/user.entity';

export enum AppointmentStatus {
  SCHEDULED = 'scheduled',
  CONFIRMED = 'confirmed',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  NO_SHOW = 'no_show',
  RESCHEDULED = 'rescheduled',
}

export enum AppointmentType {
  DEMO = 'demo',
  CALL = 'call',
  MEETING = 'meeting',
  FOLLOW_UP = 'follow_up',
  ONBOARDING = 'onboarding',
  OTHER = 'other',
}

@Entity('appointments')
@Index('idx_appointments_tenant_id', ['tenantId'])
@Index('idx_appointments_prospect_id', ['prospectId'])
@Index('idx_appointments_organizer_id', ['organizerId'])
@Index('idx_appointments_status', ['status'])
@Index('idx_appointments_start_time', ['startTime'])
export class Appointment extends BaseEntity {
  @Column({ name: 'prospect_id', type: 'uuid', nullable: true })
  @Index('idx_appointments_prospect_id_fk')
  prospectId!: string | null;

  @Column({ name: 'organizer_id', type: 'uuid' })
  @Index('idx_appointments_organizer_id_fk')
  organizerId!: string;

  @Column({
    name: 'type',
    type: 'enum',
    enum: AppointmentType,
    default: AppointmentType.MEETING,
  })
  type!: AppointmentType;

  @Column({ name: 'title', type: 'varchar', length: 500 })
  title!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: AppointmentStatus,
    default: AppointmentStatus.SCHEDULED,
  })
  status!: AppointmentStatus;

  @Column({ name: 'start_time', type: 'timestamptz' })
  startTime!: Date;

  @Column({ name: 'end_time', type: 'timestamptz' })
  endTime!: Date;

  @Column({ name: 'timezone', type: 'varchar', length: 50, default: 'UTC' })
  timezone!: string;

  @Column({ name: 'location', type: 'varchar', length: 500, nullable: true })
  location!: string | null;

  @Column({ name: 'meeting_url', type: 'text', nullable: true })
  meetingUrl!: string | null;

  @Column({
    name: 'external_event_id',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  @Index('idx_appointments_external_event_id')
  externalEventId!: string | null;

  @Column({
    name: 'calendar_provider',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  calendarProvider!: string | null;

  @Column({ name: 'reminder_sent', type: 'boolean', default: false })
  reminderSent!: boolean;

  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt!: Date | null;

  @Column({ name: 'cancellation_reason', type: 'text', nullable: true })
  cancellationReason!: string | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @ManyToOne(() => Prospect, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'prospect_id' })
  prospect!: Prospect | null;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizer_id' })
  organizer!: User;
}
