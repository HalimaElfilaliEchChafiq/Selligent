/**
 * UsageMeterService — tracks per-tenant usage and enforces plan limits.
 *
 * Design:
 *  - Usage is stored in `usage_records` as daily counters (one row per tenant per day).
 *  - Limit checks aggregate the current billing period (month or since subscription start).
 *  - Plan data is cached in Redis (5 min TTL) to avoid a DB hit on every request.
 *  - Warning threshold: 80% of limit → returns { warning: true }.
 *  - Hard limit: 100% → returns { allowed: false }.
 *
 * Usage:
 *  // In a guard or interceptor:
 *  const check = await usageMeter.checkLimit(tenantId, 'conversations');
 *  if (!check.allowed) throw new PaymentRequiredException();
 *
 *  // After creating a resource:
 *  await usageMeter.increment(tenantId, 'conversations');
 */
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

import { UsageRecord } from './entities/usage-record.entity';
import { Plan, PlanLimits } from '../admin/entities/plan.entity';
import {
  Subscription,
  SubscriptionStatus,
} from './entities/subscription.entity';
import { Tenant } from '../tenants/entities/tenant.entity';

export type UsageMetric =
  | 'conversations'
  | 'aiTokens'
  | 'storageBytes'
  | 'users'
  | 'emailsSent'
  | 'smsSent'
  | 'apiCalls';

export interface LimitCheckResult {
  /** Whether the action is allowed */
  allowed: boolean;
  /** Current usage value for this period */
  current: number;
  /** Plan limit (-1 = unlimited) */
  limit: number;
  /** True when usage is ≥ 80% of limit */
  warning: boolean;
  /** Human-readable message when blocked or warned */
  message?: string;
}

export interface UsageSummary {
  plan: { name: string; tier: string } | null;
  subscription: { status: string; currentPeriodEnd: Date | null } | null;
  metrics: Record<UsageMetric, LimitCheckResult>;
}

const PLAN_CACHE_TTL = 300; // 5 minutes
const WARNING_THRESHOLD = 0.8; // 80%

@Injectable()
export class UsageMeterService {
  private readonly logger = new Logger(UsageMeterService.name);
  private redis!: Redis;

  constructor(
    @InjectRepository(UsageRecord)
    private readonly usageRepo: Repository<UsageRecord>,
    @InjectRepository(Plan)
    private readonly planRepo: Repository<Plan>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
  ) {
    this.redis = new Redis({
      host: config.get<string>('redis.host', 'localhost'),
      port: config.get<number>('redis.port', 6379),
      password: config.get<string>('redis.password') || undefined,
      lazyConnect: true,
    });
    this.redis.on('error', (err: Error) =>
      this.logger.warn(`UsageMeter Redis: ${err.message}`),
    );
  }

  // ─── Limit enforcement ─────────────────────────────────────────────────────

  /**
   * Check whether a tenant is within their plan limit for a given metric.
   * Optionally counts as if `increment` additional units had been consumed.
   */
  async checkLimit(
    tenantId: string,
    metric: UsageMetric,
    increment = 0,
  ): Promise<LimitCheckResult> {
    const { plan } = await this.getTenantPlanData(tenantId);
    const limit = plan ? this.getLimitForMetric(plan.limits, metric) : -1;

    if (limit === -1 || limit === 0) {
      // -1 = unlimited (Enterprise / no limit set)
      return { allowed: true, current: 0, limit: -1, warning: false };
    }

    const current = await this.getPeriodUsage(tenantId, metric);
    const projected = current + increment;

    if (projected >= limit) {
      return {
        allowed: false,
        current,
        limit,
        warning: true,
        message: `Plan limit reached: ${projected}/${limit} ${metric}. Upgrade your plan to continue.`,
      };
    }

    const warning = projected / limit >= WARNING_THRESHOLD;

    return {
      allowed: true,
      current,
      limit,
      warning,
      message: warning
        ? `Approaching limit: ${projected}/${limit} ${metric} used (${Math.round((projected / limit) * 100)}%).`
        : undefined,
    };
  }

  // ─── Usage increment ───────────────────────────────────────────────────────

  /**
   * Increment a usage counter for the current day.
   * Uses an upsert on (tenant_id, date) to avoid race conditions.
   */
  async increment(
    tenantId: string,
    metric: UsageMetric,
    amount = 1,
  ): Promise<void> {
    const today = this.todayUtc();
    const col = this.metricToColumn(metric);

    try {
      await this.dataSource.query(
        `INSERT INTO usage_records (id, tenant_id, date, ${col}, metadata, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, '{}', NOW(), NOW())
         ON CONFLICT (tenant_id, date)
         DO UPDATE SET ${col} = usage_records.${col} + $3, updated_at = NOW()`,
        [tenantId, today, amount],
      );
    } catch (err) {
      // Non-fatal — usage tracking should never block the main operation
      this.logger.error(
        `Failed to increment ${metric} for tenant ${tenantId}: ${String(err)}`,
      );
    }
  }

  /**
   * Set an absolute value (snapshot) for a metric like storageBytes or users.
   * Used for metrics that represent a current state, not cumulative counts.
   */
  async setSnapshot(
    tenantId: string,
    metric: 'storageBytes' | 'users',
    value: number,
  ): Promise<void> {
    const today = this.todayUtc();
    const col = this.metricToColumn(metric);

    try {
      await this.dataSource.query(
        `INSERT INTO usage_records (id, tenant_id, date, ${col}, metadata, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, '{}', NOW(), NOW())
         ON CONFLICT (tenant_id, date)
         DO UPDATE SET ${col} = $3, updated_at = NOW()`,
        [tenantId, today, value],
      );
    } catch (err) {
      this.logger.error(
        `Failed to set ${metric} snapshot for ${tenantId}: ${String(err)}`,
      );
    }
  }

  // ─── Usage summary ────────────────────────────────────────────────────────

  /**
   * Return a complete usage vs. plan limits summary for a tenant.
   * Suitable for the billing dashboard.
   */
  async getUsageSummary(tenantId: string): Promise<UsageSummary> {
    const { plan, subscription } = await this.getTenantPlanData(tenantId);

    const metrics: Record<string, LimitCheckResult> = {};
    const allMetrics: UsageMetric[] = [
      'conversations',
      'aiTokens',
      'storageBytes',
      'users',
      'emailsSent',
      'smsSent',
      'apiCalls',
    ];

    await Promise.all(
      allMetrics.map(async (metric) => {
        metrics[metric] = await this.checkLimit(tenantId, metric);
      }),
    );

    return {
      plan: plan ? { name: plan.name, tier: plan.tier } : null,
      subscription: subscription
        ? {
            status: subscription.status,
            currentPeriodEnd: subscription.currentPeriodEnd,
          }
        : null,
      metrics: metrics as Record<UsageMetric, LimitCheckResult>,
    };
  }

  // ─── Plan data (cached) ───────────────────────────────────────────────────

  async getTenantPlanData(
    tenantId: string,
  ): Promise<{ plan: Plan | null; subscription: Subscription | null }> {
    const cacheKey = `plan:${tenantId}`;

    try {
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as {
          plan: Plan | null;
          subscription: Subscription | null;
        };
      }
    } catch {
      /* Redis unavailable */
    }

    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    const subscription = tenant
      ? ((await this.subscriptionRepo.findOne({
          where: {
            tenantId,
            status: SubscriptionStatus.ACTIVE,
          },
          order: { createdAt: 'DESC' },
        })) ??
        (await this.subscriptionRepo.findOne({
          where: { tenantId },
          order: { createdAt: 'DESC' },
        })))
      : null;

    const planId = tenant?.planId ?? subscription?.planId;
    const plan = planId
      ? await this.planRepo.findOne({ where: { id: planId } })
      : null;

    const result = { plan, subscription };

    try {
      await this.redis.setex(cacheKey, PLAN_CACHE_TTL, JSON.stringify(result));
    } catch {
      /* Redis unavailable */
    }

    return result;
  }

  /** Invalidate cached plan data — call after subscription changes */
  async invalidatePlanCache(tenantId: string): Promise<void> {
    try {
      await this.redis.del(`plan:${tenantId}`);
    } catch {
      /* Redis unavailable */
    }
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  /**
   * Aggregate usage for the current billing period (current calendar month).
   * For storage and users, returns the latest snapshot value.
   */
  private async getPeriodUsage(
    tenantId: string,
    metric: UsageMetric,
  ): Promise<number> {
    const col = this.metricToColumn(metric);
    const isSnapshot = metric === 'storageBytes' || metric === 'users';

    if (isSnapshot) {
      // Return the most recent daily value
      const result = await this.dataSource.query<Array<{ val: string }>>(
        `SELECT ${col} AS val FROM usage_records
         WHERE tenant_id = $1
         ORDER BY date DESC LIMIT 1`,
        [tenantId],
      );
      return parseInt(result[0]?.val ?? '0', 10);
    }

    // Sum for the current calendar month
    const result = await this.dataSource.query<Array<{ total: string }>>(
      `SELECT COALESCE(SUM(${col}), 0) AS total FROM usage_records
       WHERE tenant_id = $1
         AND date >= date_trunc('month', CURRENT_DATE)
         AND date <= CURRENT_DATE`,
      [tenantId],
    );

    return parseInt(result[0]?.total ?? '0', 10);
  }

  private getLimitForMetric(limits: PlanLimits, metric: UsageMetric): number {
    const map: Record<UsageMetric, keyof PlanLimits> = {
      conversations: 'maxConversationsPerMonth',
      aiTokens: 'maxApiCallsPerMonth',
      storageBytes: 'maxDocumentSizeMb',
      users: 'maxUsers',
      emailsSent: 'maxEmailsPerMonth',
      smsSent: 'maxSmsPerMonth',
      apiCalls: 'maxApiCallsPerMonth',
    };

    const key = map[metric];
    const val = limits[key];

    if (val === undefined || val === null) return -1; // unlimited

    // Convert MB to bytes for storage
    if (metric === 'storageBytes') return (val as number) * 1024 * 1024;

    return val as number;
  }

  private metricToColumn(metric: UsageMetric): string {
    const map: Record<UsageMetric, string> = {
      conversations: 'conversations',
      aiTokens: 'ai_tokens',
      storageBytes: 'storage_bytes',
      users: 'users',
      emailsSent: 'emails_sent',
      smsSent: 'sms_sent',
      apiCalls: 'api_calls',
    };
    return map[metric];
  }

  private todayUtc(): string {
    return new Date().toISOString().split('T')[0]; // 'YYYY-MM-DD'
  }
}
