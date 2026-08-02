import {
  Entity,
  Column,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('pipeline_stages')
@Index('idx_pipeline_stages_tenant_id', ['tenantId'])
@Index('idx_pipeline_stages_tenant_order', ['tenantId', 'position'])
export class PipelineStage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  @Index('idx_pipeline_stages_tenant_id_fk')
  tenantId!: string;

  @Column({ name: 'name', type: 'varchar', length: 100 })
  name!: string;

  @Column({ name: 'position', type: 'integer' })
  position!: number;

  @Column({ name: 'color', type: 'varchar', length: 7, nullable: true })
  color!: string | null;

  @Column({
    name: 'probability',
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 0,
  })
  probability!: number;

  @Column({ name: 'is_won', type: 'boolean', default: false })
  isWon!: boolean;

  @Column({ name: 'is_lost', type: 'boolean', default: false })
  isLost!: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany('Opportunity', 'stage')
  opportunities!: unknown[];
}
