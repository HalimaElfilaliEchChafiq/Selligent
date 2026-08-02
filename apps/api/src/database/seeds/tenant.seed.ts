/**
 * tenant.seed.ts
 * Seed development tenants into the `tenants` table.
 * Idempotent: uses upsert on the unique `slug` column.
 *
 * A hidden "system" tenant (slug: selligent-system) is also created to house
 * the SaaS platform admin user, since users.tenant_id is NOT NULL.
 */
import { DataSource } from 'typeorm';
import {
  Tenant,
  TenantStatus,
} from '../../modules/tenants/entities/tenant.entity';
import type { Plan } from '../../modules/admin/entities/plan.entity';

interface TenantSeedData {
  name: string;
  slug: string;
  timezone: string;
  defaultLanguage: string;
  defaultCurrency: string;
  planSlug: string | null; // null = system tenant (no plan)
}

const tenantData: TenantSeedData[] = [
  // Internal system tenant — houses the SaaS admin user
  {
    name: 'Selligent Platform',
    slug: 'selligent-system',
    timezone: 'UTC',
    defaultLanguage: 'en',
    defaultCurrency: 'USD',
    planSlug: null,
  },
  {
    name: 'Acme Corporation',
    slug: 'acme',
    timezone: 'Europe/Paris',
    defaultLanguage: 'fr',
    defaultCurrency: 'EUR',
    planSlug: 'professional',
  },
  {
    name: 'TechStart Inc',
    slug: 'techstart',
    timezone: 'America/New_York',
    defaultLanguage: 'en',
    defaultCurrency: 'USD',
    planSlug: 'starter',
  },
];

export async function seedTenants(
  dataSource: DataSource,
  planMap: Map<string, Plan>,
): Promise<Map<string, Tenant>> {
  const repo = dataSource.getRepository(Tenant);

  console.log('  → Seeding tenants…');

  for (const data of tenantData) {
    const plan = data.planSlug ? planMap.get(data.planSlug) : null;

    await repo.upsert(
      {
        name: data.name,
        slug: data.slug,
        domain: null,
        logoUrl: null,
        planId: plan?.id ?? null,
        status: TenantStatus.ACTIVE,
        settings: {
          notifications: {
            emailEnabled: true,
            smsEnabled: false,
            pushEnabled: true,
          },
        },
        timezone: data.timezone,
        defaultLanguage: data.defaultLanguage,
        defaultCurrency: data.defaultCurrency,
      },
      { conflictPaths: ['slug'], skipUpdateIfNoValuesChanged: true },
    );
  }

  const slugs = tenantData.map((t) => t.slug);
  const seeded = await repo
    .createQueryBuilder('t')
    .where('t.slug IN (:...slugs)', { slugs })
    .getMany();

  const tenantMap = new Map<string, Tenant>(seeded.map((t) => [t.slug, t]));
  console.log(`     ✓ ${tenantMap.size} tenants upserted`);
  return tenantMap;
}
