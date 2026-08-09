import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  AfterLoad,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Prospect } from '../../prospects/entities/prospect.entity';
import { User } from '../../users/entities/user.entity';
import { Opportunity } from './opportunity.entity';

export enum TaskStatus {
  TODO = 'todo',
  IN_PROGRESS = 'in_progress',
  DONE = 'done',
  CANCELLED = 'cancelled',
}

export enum TaskPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

@Entity('tasks')
@Index('idx_tasks_tenant_id', ['tenantId'])
@Index('idx_tasks_assigned_to_id', ['assignedToId'])
@Index('idx_tasks_prospect_id', ['prospectId'])
@Index('idx_tasks_status', ['status'])
@Index('idx_tasks_due_date', ['dueDate'])
export class Task extends BaseEntity {
  @Column({ name: 'prospect_id', type: 'uuid', nullable: true })
  @Index('idx_tasks_prospect_id_fk')
  prospectId!: string | null;

  @Column({ name: 'opportunity_id', type: 'uuid', nullable: true })
  @Index('idx_tasks_opportunity_id_fk')
  opportunityId!: string | null;

  @Column({ name: 'assigned_to_id', type: 'uuid', nullable: true })
  @Index('idx_tasks_assigned_to_id_fk')
  assignedToId!: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  @Index('idx_tasks_created_by_id')
  createdById!: string | null;

  @Column({ name: 'title', type: 'varchar', length: 500 })
  title!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: TaskStatus,
    default: TaskStatus.TODO,
  })
  status!: TaskStatus;

  @Column({
    name: 'priority',
    type: 'enum',
    enum: TaskPriority,
    default: TaskPriority.MEDIUM,
  })
  priority!: TaskPriority;

  @Column({ name: 'due_date', type: 'timestamptz', nullable: true })
  dueDate!: Date | null;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt!: Date | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  /**
   * Virtual field — not persisted to the database.
   * Set by the @AfterLoad hook so callers always get the current overdue status.
   */
  isOverdue!: boolean;

  @AfterLoad()
  setIsOverdue(): void {
    this.isOverdue =
      this.dueDate !== null &&
      new Date(this.dueDate) < new Date() &&
      this.status !== TaskStatus.DONE &&
      this.status !== TaskStatus.CANCELLED;
  }

  @ManyToOne(() => Prospect, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'prospect_id' })
  prospect!: Prospect | null;

  @ManyToOne(() => Opportunity, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'opportunity_id' })
  opportunity!: Opportunity | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo!: User | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy!: User | null;
}
