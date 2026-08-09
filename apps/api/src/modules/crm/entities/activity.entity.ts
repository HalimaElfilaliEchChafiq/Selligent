import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Prospect } from '../../prospects/entities/prospect.entity';
import { User } from '../../users/entities/user.entity';
import { Opportunity } from './opportunity.entity';

export enum ActivityType {
  CALL = 'call',
  EMAIL = 'email',
  MEETING = 'meeting',
  DEMO = 'demo',
  FOLLOW_UP = 'follow_up',
  NOTE = 'note',
  TASK = 'task',
  WHATSAPP = 'whatsapp',
}

export enum ActivityOutcome {
  POSITIVE = 'positive',
  NEUTRAL = 'neutral',
  NEGATIVE = 'negative',
  NO_ANSWER = 'no_answer',
  SCHEDULED = 'scheduled',
}

@Entity('activities')
@Index('idx_activities_tenant_id', ['tenantId'])
@Index('idx_activities_prospect_id', ['prospectId'])
@Index('idx_activities_user_id', ['userId'])
@Index('idx_activities_type', ['type'])
@Index('idx_activities_occurred_at', ['occurredAt'])
export class Activity extends BaseEntity {
  @Column({ name: 'prospect_id', type: 'uuid', nullable: true })
  @Index('idx_activities_prospect_id_fk')
  prospectId!: string | null;

  @Column({ name: 'opportunity_id', type: 'uuid', nullable: true })
  @Index('idx_activities_opportunity_id_fk')
  opportunityId!: string | null;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  @Index('idx_activities_user_id_fk')
  userId!: string | null;

  @Column({ name: 'type', type: 'enum', enum: ActivityType })
  type!: ActivityType;

  @Column({ name: 'title', type: 'varchar', length: 500 })
  title!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({
    name: 'outcome',
    type: 'enum',
    enum: ActivityOutcome,
    nullable: true,
  })
  outcome!: ActivityOutcome | null;

  @Column({ name: 'duration_minutes', type: 'integer', nullable: true })
  durationMinutes!: number | null;

  @Column({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt!: Date;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @ManyToOne(() => Prospect, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'prospect_id' })
  prospect!: Prospect | null;

  @ManyToOne(() => Opportunity, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'opportunity_id' })
  opportunity!: Opportunity | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user!: User | null;
}
