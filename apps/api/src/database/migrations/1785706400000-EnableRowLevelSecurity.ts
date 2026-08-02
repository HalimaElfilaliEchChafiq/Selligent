import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EnableRowLevelSecurity1785706400000
 *
 * Enables PostgreSQL Row-Level Security (RLS) on every tenant-scoped table so
 * that each query is automatically filtered to the current tenant's rows.
 *
 * How it works at runtime:
 *   1. The TenantResolverMiddleware resolves the tenant from the JWT / request
 *      and calls `SELECT set_tenant_id('<uuid>')` on the TypeORM connection
 *      before any query is executed.
 *   2. Every SELECT / INSERT / UPDATE / DELETE on a protected table is then
 *      automatically filtered by the `tenant_isolation` policy:
 *        USING (tenant_id = current_setting('app.current_tenant_id')::uuid)
 *   3. Queries that have NOT set the config parameter (e.g. raw psql sessions
 *      without calling set_tenant_id) will receive 0 rows because
 *      current_setting() raises an error when the key is missing, which
 *      PostgreSQL treats as a policy violation.
 *
 * Tables excluded from RLS (global / cross-tenant):
 *   - tenants         (no tenant_id column; accessed cross-tenant by design)
 *   - plans           (no tenant_id column; global catalog)
 *   - audit_logs      (has tenant_id but intentionally readable across tenants
 *                      by the SaaS admin — enforce access in the app layer)
 *   - typeorm_migrations (internal framework table)
 *
 * IMPORTANT: The database role used by the application must NOT be a superuser,
 * otherwise RLS is bypassed. The `selligent` role should be a regular role.
 */

/** All tenant-scoped tables to protect with RLS. */
const TENANT_TABLES = [
  'activities',
  'analytics_events',
  'api_keys',
  'appointments',
  'calendar_connections',
  'categories',
  'conversations',
  'coupons',
  'crm_connections',
  'document_chunks',
  'documents',
  'email_events',
  'email_sequences',
  'email_templates',
  'field_mappings',
  'invoices',
  'messages',
  'metric_snapshots',
  'notification_preferences',
  'notifications',
  'opportunities',
  'pipeline_stages',
  'products',
  'prospect_notes',
  'prospects',
  'quote_line_items',
  'quotes',
  'refresh_tokens',
  'subscriptions',
  'sync_logs',
  'tasks',
  'users',
  'visitors',
  'webhook_deliveries',
  'webhook_endpoints',
  'widget_configs',
] as const;

export class EnableRowLevelSecurity1785706400000 implements MigrationInterface {
  name = 'EnableRowLevelSecurity1785706400000';

  // ── UP ────────────────────────────────────────────────────────────────────

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Helper function — lets the application set the active tenant for the
    //    current transaction via: SELECT set_tenant_id('<uuid>');
    //    The third argument `true` makes it transaction-local (reset on COMMIT).
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION set_tenant_id(tid uuid)
      RETURNS void
      LANGUAGE plpgsql
      SECURITY DEFINER
      AS $$
      BEGIN
        PERFORM set_config('app.current_tenant_id', tid::text, true);
      END;
      $$
    `);

    // 2. Enable RLS and create isolation policy on every tenant-scoped table.
    //    We use `CREATE POLICY … USING (…)` which applies to SELECT, UPDATE,
    //    DELETE.  For INSERT we rely on the application always supplying the
    //    correct tenant_id; adding a WITH CHECK clause would enforce it at the
    //    DB level too but requires the app to have already set the config.
    for (const table of TENANT_TABLES) {
      // Enable RLS — no-op if already enabled (idempotent flag not available
      // before PG 15, so we guard via the policy existence check instead).
      await queryRunner.query(
        `ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`,
      );

      // Force RLS even for the table owner (i.e. the `selligent` DB role).
      // Without this, the owner bypasses RLS by default.
      await queryRunner.query(
        `ALTER TABLE "${table}" FORCE ROW LEVEL SECURITY`,
      );

      // Drop the policy first so the migration is safely re-runnable.
      await queryRunner.query(
        `DROP POLICY IF EXISTS tenant_isolation ON "${table}"`,
      );

      // Create the isolation policy.
      // current_setting('app.current_tenant_id', true) — the second argument
      // `true` means "return NULL instead of raising an error when the setting
      // is missing", so unset sessions see no rows rather than a hard error.
      await queryRunner.query(`
        CREATE POLICY tenant_isolation ON "${table}"
          USING (
            tenant_id = current_setting('app.current_tenant_id', true)::uuid
          )
      `);
    }
  }

  // ── DOWN ──────────────────────────────────────────────────────────────────

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Reverse: drop policies, disable FORCE RLS, disable RLS.
    for (const table of TENANT_TABLES) {
      await queryRunner.query(
        `DROP POLICY IF EXISTS tenant_isolation ON "${table}"`,
      );

      await queryRunner.query(
        `ALTER TABLE "${table}" NO FORCE ROW LEVEL SECURITY`,
      );

      await queryRunner.query(
        `ALTER TABLE "${table}" DISABLE ROW LEVEL SECURITY`,
      );
    }

    // Drop the helper function last.
    await queryRunner.query(`DROP FUNCTION IF EXISTS set_tenant_id(uuid)`);
  }
}
