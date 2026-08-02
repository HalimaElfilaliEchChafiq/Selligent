/**
 * plan.seed.ts
 * Seed subscription plans into the `plans` table.
 * Idempotent: uses upsert on the unique `slug` column.
 */
import { DataSource } from 'typeorm';
import {
  Plan,
  PlanTier,
  PlanStatus,
  PlanFeatures,
  PlanLimits,
} from '../../modules/admin/entities/plan.entity';

interface PlanSeedData {
  name: string;
  slug: string;
  description: string;
  tier: PlanTier;
  priceMonthly: number;
  priceYearly: number;
  limits: PlanLimits;
  features: PlanFeatures;
  sortOrder: number;
  trialDays: number;
}

const plans: PlanSeedData[] = [
  {
    name: 'Starter',
    slug: 'starter',
    description:
      'Perfect for small teams getting started with AI-powered sales.',
    tier: PlanTier.STARTER,
    priceMonthly: 49,
    priceYearly: 470,
    limits: {
      maxUsers: 2,
      maxConversationsPerMonth: 500,
      maxDocuments: 50,
      maxDocumentSizeMb: 1024, // 1 GB
    },
    features: {
      aiSalesAgent: true,
      knowledgeBase: true,
      voiceAi: false,
      whatsappAi: false,
      emailAi: false,
      crmSync: false,
      advancedAnalytics: false,
      customBranding: false,
      apiAccess: false,
      webhooks: false,
      ssoSaml: false,
      prioritySupport: false,
      dedicatedAccountManager: false,
    },
    sortOrder: 1,
    trialDays: 14,
  },
  {
    name: 'Professional',
    slug: 'professional',
    description:
      'For growing teams that need CRM, analytics, and multi-channel AI.',
    tier: PlanTier.PROFESSIONAL,
    priceMonthly: 149,
    priceYearly: 1430,
    limits: {
      maxUsers: 10,
      maxConversationsPerMonth: 5000,
      maxDocuments: 500,
      maxDocumentSizeMb: 10240, // 10 GB
    },
    features: {
      aiSalesAgent: true,
      knowledgeBase: true,
      voiceAi: false,
      whatsappAi: true,
      emailAi: true,
      crmSync: true,
      advancedAnalytics: true,
      customBranding: false,
      apiAccess: false,
      webhooks: false,
      ssoSaml: false,
      prioritySupport: false,
      dedicatedAccountManager: false,
    },
    sortOrder: 2,
    trialDays: 14,
  },
  {
    name: 'Business',
    slug: 'business',
    description:
      'Advanced plan with API access, webhooks, and custom domain support.',
    tier: PlanTier.BUSINESS,
    priceMonthly: 399,
    priceYearly: 3830,
    limits: {
      maxUsers: 50,
      maxConversationsPerMonth: 50000,
      maxDocuments: 5000,
      maxDocumentSizeMb: 102400, // 100 GB
    },
    features: {
      aiSalesAgent: true,
      knowledgeBase: true,
      voiceAi: true,
      whatsappAi: true,
      emailAi: true,
      crmSync: true,
      advancedAnalytics: true,
      customBranding: true,
      apiAccess: true,
      webhooks: true,
      ssoSaml: false,
      prioritySupport: false,
      dedicatedAccountManager: false,
    },
    sortOrder: 3,
    trialDays: 14,
  },
  {
    name: 'Enterprise',
    slug: 'enterprise',
    description:
      'Unlimited scale with priority support, SLA guarantees, and SSO.',
    tier: PlanTier.ENTERPRISE,
    priceMonthly: 0, // Custom pricing — handled off-platform
    priceYearly: 0,
    limits: {
      // No limits — undefined means unlimited
    },
    features: {
      aiSalesAgent: true,
      knowledgeBase: true,
      voiceAi: true,
      whatsappAi: true,
      emailAi: true,
      crmSync: true,
      advancedAnalytics: true,
      customBranding: true,
      apiAccess: true,
      webhooks: true,
      ssoSaml: true,
      prioritySupport: true,
      dedicatedAccountManager: true,
    },
    sortOrder: 4,
    trialDays: 30,
  },
];

export async function seedPlans(
  dataSource: DataSource,
): Promise<Map<string, Plan>> {
  const repo = dataSource.getRepository(Plan);

  console.log('  → Seeding plans…');

  for (const data of plans) {
    await repo.upsert(
      {
        name: data.name,
        slug: data.slug,
        description: data.description,
        tier: data.tier,
        status: PlanStatus.ACTIVE,
        priceMonthly: data.priceMonthly,
        priceYearly: data.priceYearly,
        currency: 'USD',
        limits: data.limits,
        features: data.features,
        isPubliclyVisible: data.tier !== PlanTier.ENTERPRISE,
        sortOrder: data.sortOrder,
        trialDays: data.trialDays,
        metadata: {},
      },
      { conflictPaths: ['slug'], skipUpdateIfNoValuesChanged: true },
    );
  }

  const seeded = await repo.findBy(plans.map((p) => ({ slug: p.slug })));

  const planMap = new Map<string, Plan>(seeded.map((p) => [p.slug, p]));
  console.log(`     ✓ ${planMap.size} plans upserted`);
  return planMap;
}
