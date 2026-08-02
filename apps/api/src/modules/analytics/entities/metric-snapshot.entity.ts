import {
  Entity,
  Column,
  Index,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Unique,
} from 'typeorm';

export enum MetricSnapshotGranularity {
  HOUR = 'hour',
  DAY = 'day',
  WEEK = 'week',
  MONTH = 'month',
}

/**
 * MetricSnapshot entity — pre-aggregated metrics for fast dashboard queries.
 * Append-only: replaced by new snapshots rather than updated in place.
 * Unique on (tenant_id, metric_name, granularity, period_start) to prevent duplicates.
 */
@Entity('metric_snapshots')
@Unique('uq_metric_snapshots_tenant_metric_period', [
  'tenantId',
  'metricName',
  'granularity',
  'periodStart',
])
@Index('idx_metric_snapshots_tenant_id', ['tenantId'])
@Index('idx_metric_snapshots_metric_name', ['metricName'])
@Index('idx_metric_snapshots_period_start', ['periodStart'])
@Index('idx_metric_snapshots_tenant_name_period', [
  'tenantId',
  'metricName',
  'periodStart',
])
export class MetricSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  @Index('idx_metric_snapshots_tenant_id_fk')
  tenantId!: string;

  @Column({ name: 'metric_name', type: 'varchar', length: 100 })
  metricName!: string;

  @Column({
    name: 'granularity',
    type: 'enum',
    enum: MetricSnapshotGranularity,
  })
  granularity!: MetricSnapshotGranularity;

  @Column({ name: 'period_start', type: 'timestamptz' })
  periodStart!: Date;

  @Column({ name: 'period_end', type: 'timestamptz' })
  periodEnd!: Date;

  @Column({ name: 'value', type: 'decimal', precision: 20, scale: 4 })
  value!: number;

  @Column({ name: 'count', type: 'integer', default: 0 })
  count!: number;

  @Column({ name: 'dimensions', type: 'jsonb', default: {} })
  dimensions!: Record<string, string | number>;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
