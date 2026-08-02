/**
 * seed.ts — Main seed runner
 *
 * Initialises the TypeORM DataSource then calls each sub-seed in dependency
 * order (plans → tenants → users → pipelines).
 *
 * Usage:
 *   pnpm seed                (from apps/api)
 *   ts-node -r tsconfig-paths/register src/database/seeds/seed.ts
 *
 * Seeds are fully idempotent — running twice produces no duplicates.
 */
import 'reflect-metadata';
import { AppDataSource } from '../../config/data-source';
import { seedPlans } from './plan.seed';
import { seedTenants } from './tenant.seed';
import { seedUsers } from './user.seed';
import { seedPipelines } from './pipeline.seed';

async function seed(): Promise<void> {
  console.log('\n🌱  Selligent seed runner starting…\n');

  // ── Connect ──────────────────────────────────────────────────────────────
  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
    console.log('✅  Database connected\n');
  }

  try {
    // ── 1. Plans (no dependencies) ─────────────────────────────────────────
    const planMap = await seedPlans(AppDataSource);

    // ── 2. Tenants (depends on plans for plan_id FK) ───────────────────────
    const tenantMap = await seedTenants(AppDataSource, planMap);

    // ── 3. Users (depends on tenants for tenant_id FK) ────────────────────
    await seedUsers(AppDataSource, tenantMap);

    // ── 4. Pipeline stages (depends on tenants) ───────────────────────────
    await seedPipelines(AppDataSource, tenantMap);

    console.log('\n🎉  Seeding complete!\n');
    console.log(
      [
        '  Credentials summary:',
        '  ┌──────────────────────────────┬────────────────┬──────────────────────┐',
        '  │ Email                        │ Password       │ Role                 │',
        '  ├──────────────────────────────┼────────────────┼──────────────────────┤',
        '  │ admin@selligent.com           │ Admin123!      │ saas_admin           │',
        '  │ admin@acme.com                │ Admin123!      │ company_admin (Acme) │',
        '  │ sales@acme.com                │ Sales123!      │ commercial (Acme)    │',
        '  │ admin@techstart.com           │ Admin123!      │ company_admin (Tech) │',
        '  └──────────────────────────────┴────────────────┴──────────────────────┘',
      ].join('\n'),
    );
  } finally {
    await AppDataSource.destroy();
    console.log('🔌  Database connection closed');
  }
}

seed().catch((err: unknown) => {
  console.error('\n❌  Seed failed:', err);
  process.exit(1);
});
