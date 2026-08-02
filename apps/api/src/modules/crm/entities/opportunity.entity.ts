import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Prospect } from '../../prospects/entities/prospect.entity';
import { PipelineStage } from './pipeline-stage.entity';
import { User } from '../../users/entities/user.entity';

export enum OpportunityStatus {
  OPEN = 'open',
  WON = 'won',
  LOST = 'lost',
  ON_HOLD = 'on_hold',
}

@Entity('opportunities')
@Index('idx_opportunities_tenant_status', ['tenantId', 'status'])
@Index('idx_opportunities_prospect_id', ['prospectId'])
@Index('idx_opportunities_stage_id', ['stageId'])
@Index('idx_opportunities_assigned_to_id', ['assignedToId'])
@Index('idx_opportunities_close_date', ['closeDate'])
export class Opportunity extends BaseEntity {
  @Column({ name: 'prospect_id', type: 'uuid' })
  @Index('idx_opportunities_prospect_id_fk')
  prospectId!: string;

  @Column({ name: 'stage_id', type: 'uuid' })
  @Index('idx_opportunities_stage_id_fk')
  stageId!: string;

  @Column({ name: 'assigned_to_id', type: 'uuid', nullable: true })
  @Index('idx_opportunities_assigned_to_id_fk')
  assignedToId!: string | null;

  @Column({ name: 'title', type: 'varchar', length: 500 })
  title!: string;

  @Column({
    name: 'value',
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
  })
  value!: number | null;

  @Column({ name: 'currency', type: 'varchar', length: 3, default: 'USD' })
  currency!: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: OpportunityStatus,
    default: OpportunityStatus.OPEN,
  })
  status!: OpportunityStatus;

  @Column({ name: 'close_date', type: 'date', nullable: true })
  closeDate!: Date | null;

  @Column({
    name: 'probability',
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  probability!: number | null;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'lost_reason', type: 'text', nullable: true })
  lostReason!: string | null;

  @Column({ name: 'won_at', type: 'timestamptz', nullable: true })
  wonAt!: Date | null;

  @Column({ name: 'lost_at', type: 'timestamptz', nullable: true })
  lostAt!: Date | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @ManyToOne(() => Prospect, (prospect) => prospect.opportunities, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'prospect_id' })
  prospect!: Prospect;

  @ManyToOne(() => PipelineStage, (stage) => stage.opportunities, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'stage_id' })
  stage!: PipelineStage;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo!: User | null;
}
