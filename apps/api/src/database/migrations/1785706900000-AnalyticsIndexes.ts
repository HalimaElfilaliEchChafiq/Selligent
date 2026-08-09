import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: Analytics — GIN index on properties JSONB for AI stats queries,
 * composite index for snapshot history queries, and partial index for
 * the aggregation worker query pattern.
 */
export class AnalyticsIndexes1785706900000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // GIN index on event properties (for JSON path queries like ->>'responseTimeMs')
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_analytics_events_properties_gin
        ON analytics_events USING GIN (properties)
    `);

    // Composite index for aggregation worker (recent events per tenant per type)
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_analytics_events_tenant_type_created
        ON analytics_events (tenant_id, type, created_at DESC)
    `);

    // Snapshot lookup index for dashboard API (tenant + metric + period range)
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_metric_snapshots_lookup
        ON metric_snapshots (tenant_id, metric_name, granularity, period_start DESC)
    `);

    // Partial index for "recent" events (aggregation window)
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_analytics_events_recent
        ON analytics_events (tenant_id, created_at DESC)
        WHERE created_at > NOW() - INTERVAL '90 days'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS idx_analytics_events_properties_gin`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS idx_analytics_events_tenant_type_created`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS idx_metric_snapshots_lookup`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_analytics_events_recent`);
  }
}
