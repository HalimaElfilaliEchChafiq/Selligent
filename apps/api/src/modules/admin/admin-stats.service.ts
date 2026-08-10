/**
 * AdminStatsService — global platform statistics for SaaS admin dashboard.
 *
 * All queries use raw SQL for efficiency across potentially large datasets.
 * Results are not cached — intended for admin-only dashboards where
 * real-time accuracy matters more than performance.
 */
import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface GlobalStats {
  tenants: {
    total: number;
    active: number;
    suspended: number;
    deleted: number;
    newThisMonth: number;
    newLastMonth: number;
  };
  users: {
    total: number;
    activeThisMonth: number;
  };
  conversations: {
    total: number;
    thisMonth: number;
  };
  revenue: {
    mrr: number;
    arr: number;
    activeSubscriptions: number;
    byPlanTier: Record<string, { count: number; mrr: number }>;
  };
  churn: {
    cancelledThisMonth: number;
    churnRate: number; // percentage
  };
}

@Injectable()
export class AdminStatsService {
  private readonly logger = new Logger(AdminStatsService.name);

  constructor(private readonly dataSource: DataSource) {}

  async getGlobalStats(): Promise<GlobalStats> {
    const [
      tenantStats,
      userStats,
      conversationStats,
      revenueStats,
      churnStats,
    ] = await Promise.all([
      this.getTenantStats(),
      this.getUserStats(),
      this.getConversationStats(),
      this.getRevenueStats(),
      this.getChurnStats(),
    ]);

    return {
      tenants: tenantStats,
      users: userStats,
      conversations: conversationStats,
      revenue: revenueStats,
      churn: churnStats,
    };
  }

  async getRevenueBreakdown(): Promise<{
    byPlan: Array<{
      planName: string;
      tier: string;
      tenantCount: number;
      mrr: number;
    }>;
    byMonth: Array<{
      month: string;
      mrr: number;
      newSubscriptions: number;
      cancelled: number;
    }>;
  }> {
    const byPlan = await this.dataSource.query<
      Array<{
        plan_name: string;
        tier: string;
        tenant_count: string;
        mrr: string;
      }>
    >(`
      SELECT
        p.name        AS plan_name,
        p.tier,
        COUNT(s.id)   AS tenant_count,
        COALESCE(SUM(s.amount), 0) AS mrr
      FROM subscriptions s
      JOIN plans p ON p.id = s.plan_id
      WHERE s.status IN ('active', 'trialing')
      GROUP BY p.id, p.name, p.tier
      ORDER BY mrr DESC
    `);

    const byMonth = await this.dataSource.query<
      Array<{ month: string; mrr: string; new_subs: string; cancelled: string }>
    >(`
      SELECT
        TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') AS month,
        COALESCE(SUM(CASE WHEN status IN ('active','trialing') THEN amount ELSE 0 END), 0) AS mrr,
        COUNT(CASE WHEN status IN ('active','trialing') THEN 1 END) AS new_subs,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) AS cancelled
      FROM subscriptions
      WHERE created_at >= NOW() - INTERVAL '12 months'
      GROUP BY DATE_TRUNC('month', created_at)
      ORDER BY month ASC
    `);

    return {
      byPlan: byPlan.map((r) => ({
        planName: r.plan_name,
        tier: r.tier,
        tenantCount: parseInt(r.tenant_count, 10),
        mrr: parseFloat(r.mrr),
      })),
      byMonth: byMonth.map((r) => ({
        month: r.month,
        mrr: parseFloat(r.mrr),
        newSubscriptions: parseInt(r.new_subs, 10),
        cancelled: parseInt(r.cancelled, 10),
      })),
    };
  }

  async getTenantGrowth(): Promise<
    Array<{ month: string; newTenants: number; cumulative: number }>
  > {
    const rows = await this.dataSource.query<
      Array<{ month: string; new_tenants: string; cumulative: string }>
    >(`
      SELECT
        TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') AS month,
        COUNT(*) AS new_tenants,
        SUM(COUNT(*)) OVER (ORDER BY DATE_TRUNC('month', created_at)) AS cumulative
      FROM tenants
      WHERE created_at >= NOW() - INTERVAL '12 months'
        AND deleted_at IS NULL
      GROUP BY DATE_TRUNC('month', created_at)
      ORDER BY month ASC
    `);

    return rows.map((r) => ({
      month: r.month,
      newTenants: parseInt(r.new_tenants, 10),
      cumulative: parseInt(r.cumulative, 10),
    }));
  }

  // ─── Private helpers ───────────────────────────────────────────────────────

  private async getTenantStats() {
    const rows = await this.dataSource.query<
      Array<{ status: string; count: string }>
    >(`
      SELECT status, COUNT(*) AS count
      FROM tenants
      WHERE deleted_at IS NULL
      GROUP BY status
    `);

    const byStatus: Record<string, number> = {};
    for (const row of rows) {
      byStatus[row.status] = parseInt(row.count, 10);
    }

    const [thisMonth, lastMonth, deleted] = await Promise.all([
      this.dataSource.query<[{ count: string }]>(
        `SELECT COUNT(*) AS count FROM tenants WHERE created_at >= DATE_TRUNC('month', NOW()) AND deleted_at IS NULL`,
      ),
      this.dataSource.query<[{ count: string }]>(
        `SELECT COUNT(*) AS count FROM tenants WHERE created_at >= DATE_TRUNC('month', NOW() - INTERVAL '1 month') AND created_at < DATE_TRUNC('month', NOW()) AND deleted_at IS NULL`,
      ),
      this.dataSource.query<[{ count: string }]>(
        `SELECT COUNT(*) AS count FROM tenants WHERE deleted_at IS NOT NULL`,
      ),
    ]);

    return {
      total: Object.values(byStatus).reduce((a, b) => a + b, 0),
      active: byStatus['active'] ?? 0,
      suspended: byStatus['suspended'] ?? 0,
      deleted: parseInt(deleted[0].count, 10),
      newThisMonth: parseInt(thisMonth[0].count, 10),
      newLastMonth: parseInt(lastMonth[0].count, 10),
    };
  }

  private async getUserStats() {
    const [total, active] = await Promise.all([
      this.dataSource.query<[{ count: string }]>(
        `SELECT COUNT(*) AS count FROM users WHERE deleted_at IS NULL`,
      ),
      this.dataSource.query<[{ count: string }]>(
        `SELECT COUNT(*) AS count FROM users WHERE last_login_at >= NOW() - INTERVAL '30 days' AND deleted_at IS NULL`,
      ),
    ]);
    return {
      total: parseInt(total[0].count, 10),
      activeThisMonth: parseInt(active[0].count, 10),
    };
  }

  private async getConversationStats() {
    try {
      const [total, thisMonth] = await Promise.all([
        this.dataSource.query<[{ count: string }]>(
          `SELECT COUNT(*) AS count FROM conversations`,
        ),
        this.dataSource.query<[{ count: string }]>(
          `SELECT COUNT(*) AS count FROM conversations WHERE created_at >= DATE_TRUNC('month', NOW())`,
        ),
      ]);
      return {
        total: parseInt(total[0].count, 10),
        thisMonth: parseInt(thisMonth[0].count, 10),
      };
    } catch {
      return { total: 0, thisMonth: 0 }; // conversations table may not exist yet
    }
  }

  private async getRevenueStats() {
    try {
      const rows = await this.dataSource.query<
        Array<{ tier: string; count: string; mrr: string }>
      >(`
        SELECT p.tier, COUNT(s.id) AS count, COALESCE(SUM(s.amount), 0) AS mrr
        FROM subscriptions s
        JOIN plans p ON p.id = s.plan_id
        WHERE s.status IN ('active', 'trialing')
        GROUP BY p.tier
      `);

      const byPlanTier: Record<string, { count: number; mrr: number }> = {};
      let totalMrr = 0;
      let activeSubscriptions = 0;

      for (const row of rows) {
        const mrr = parseFloat(row.mrr);
        byPlanTier[row.tier] = { count: parseInt(row.count, 10), mrr };
        totalMrr += mrr;
        activeSubscriptions += parseInt(row.count, 10);
      }

      return {
        mrr: totalMrr,
        arr: totalMrr * 12,
        activeSubscriptions,
        byPlanTier,
      };
    } catch {
      return { mrr: 0, arr: 0, activeSubscriptions: 0, byPlanTier: {} };
    }
  }

  private async getChurnStats() {
    try {
      const [cancelled, total] = await Promise.all([
        this.dataSource.query<[{ count: string }]>(
          `SELECT COUNT(*) AS count FROM subscriptions WHERE status = 'cancelled' AND updated_at >= DATE_TRUNC('month', NOW())`,
        ),
        this.dataSource.query<[{ count: string }]>(
          `SELECT COUNT(*) AS count FROM subscriptions WHERE status IN ('active', 'trialing', 'cancelled') AND created_at < DATE_TRUNC('month', NOW())`,
        ),
      ]);
      const cancelledCount = parseInt(cancelled[0].count, 10);
      const totalCount = parseInt(total[0].count, 10);
      const churnRate =
        totalCount > 0 ? (cancelledCount / totalCount) * 100 : 0;
      return {
        cancelledThisMonth: cancelledCount,
        churnRate: Math.round(churnRate * 100) / 100,
      };
    } catch {
      return { cancelledThisMonth: 0, churnRate: 0 };
    }
  }
}
