/**
 * admin-api.ts — Typed client for all SaaS admin API endpoints.
 * Base URL: /api/v1/admin/*
 */
import { apiClient } from './api-client';

// ─── Shared types ──────────────────────────────────────────────────────────────

export type TenantStatus = 'active' | 'suspended' | 'deleted';

export interface AdminTenant {
  id: string;
  name: string;
  slug: string;
  domain?: string;
  logoUrl?: string;
  status: TenantStatus;
  timezone?: string;
  defaultLanguage?: string;
  defaultCurrency?: string;
  userCount?: number;
  plan?: AdminPlan;
  subscription?: AdminSubscription;
  createdAt: string;
  updatedAt: string;
  suspendedAt?: string;
  suspensionReason?: string;
  [key: string]: unknown;
}

export interface AdminPlan {
  id: string;
  name: string;
  tier: string;
  price: number;
  currency: string;
  interval: 'month' | 'year';
  isActive: boolean;
  isDeprecated: boolean;
  features?: Record<string, boolean>;
  limits?: Record<string, number>;
}

export interface AdminSubscription {
  id: string;
  status: 'active' | 'trialing' | 'past_due' | 'cancelled' | 'paused';
  amount: number;
  currency: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  cancelledAt?: string;
  stripeSubscriptionId?: string;
  planId: string;
  tenantId: string;
}

export interface AdminUser {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role: string;
  isActive: boolean;
  lastLoginAt?: string;
  createdAt: string;
  [key: string]: unknown;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actorId?: string;
  tenantId?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
  [key: string]: unknown;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ─── Global stats types ────────────────────────────────────────────────────────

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
    churnRate: number;
  };
}

export interface RevenueBreakdown {
  byPlan: Array<{ planName: string; tier: string; tenantCount: number; mrr: number }>;
  byMonth: Array<{ month: string; mrr: number; newSubscriptions: number; cancelled: number }>;
}

export interface TenantGrowthPoint {
  month: string;
  newTenants: number;
  cumulative: number;
}

// ─── Monitoring types ──────────────────────────────────────────────────────────

export interface SystemHealth {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  components: {
    database: { status: 'up' | 'down'; latencyMs: number };
    redis: { status: 'up' | 'down'; latencyMs: number };
    queues: { status: 'up' | 'degraded' | 'down'; totalPending: number; totalFailed: number };
  };
}

export interface QueueStats {
  name: string;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
}

export interface ErrorRateSummary {
  period: string;
  totalErrors: number;
  byAction: Array<{ action: string; count: number }>;
  topAffectedTenants: Array<{ tenantId: string | null; count: number }>;
}

// ─── Admin Tenants API ─────────────────────────────────────────────────────────

export interface TenantFilterParams {
  status?: TenantStatus;
  search?: string;
  planId?: string;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortDir?: 'ASC' | 'DESC';
}

export const adminTenantsApi = {
  list: async (params: TenantFilterParams = {}): Promise<PaginatedResult<AdminTenant>> => {
    const { data } = await apiClient.get('/admin/tenants', { params });
    return data;
  },

  getOne: async (id: string): Promise<AdminTenant> => {
    const { data } = await apiClient.get(`/admin/tenants/${id}`);
    return data;
  },

  getSettings: async (id: string): Promise<AdminTenant> => {
    const { data } = await apiClient.get(`/admin/support/tenants/${id}/settings`);
    return data;
  },

  getUsers: async (id: string): Promise<AdminUser[]> => {
    const { data } = await apiClient.get(`/admin/support/tenants/${id}/users`);
    return data;
  },

  getAuditLog: async (
    id: string,
    params: { page?: number; pageSize?: number } = {},
  ): Promise<PaginatedResult<AuditLogEntry>> => {
    const { data } = await apiClient.get(`/admin/support/tenants/${id}/audit-log`, { params });
    return data;
  },

  suspend: async (id: string, reason: string, suspendedUntil?: string): Promise<AdminTenant> => {
    const { data } = await apiClient.post(`/admin/tenants/${id}/suspend`, {
      reason,
      suspendedUntil,
    });
    return data;
  },

  reactivate: async (id: string): Promise<AdminTenant> => {
    const { data } = await apiClient.post(`/admin/tenants/${id}/reactivate`);
    return data;
  },

  resetUserPassword: async (tenantId: string, userId: string): Promise<{ resetToken: string }> => {
    const { data } = await apiClient.post(
      `/admin/support/tenants/${tenantId}/users/${userId}/reset-password`,
    );
    return data;
  },
};

// ─── Admin Stats API ───────────────────────────────────────────────────────────

export const adminStatsApi = {
  getGlobal: async (): Promise<GlobalStats> => {
    const { data } = await apiClient.get('/admin/stats');
    return data;
  },

  getRevenue: async (): Promise<RevenueBreakdown> => {
    const { data } = await apiClient.get('/admin/stats/revenue');
    return data;
  },

  getTenantGrowth: async (): Promise<TenantGrowthPoint[]> => {
    const { data } = await apiClient.get('/admin/stats/tenants');
    return data;
  },
};

// ─── Admin Monitoring API ──────────────────────────────────────────────────────

export const adminMonitoringApi = {
  getHealth: async (): Promise<SystemHealth> => {
    const { data } = await apiClient.get('/admin/monitoring/health');
    return data;
  },

  getQueues: async (): Promise<QueueStats[]> => {
    const { data } = await apiClient.get('/admin/monitoring/queues');
    return data;
  },

  getErrors: async (hours = 24): Promise<ErrorRateSummary> => {
    const { data } = await apiClient.get('/admin/monitoring/errors', { params: { hours } });
    return data;
  },
};

// ─── Admin Impersonation API ───────────────────────────────────────────────────

export interface ImpersonationResult {
  accessToken: string;
  expiresAt: number;
  targetUser: { id: string; email: string; tenantId: string };
}

export const adminImpersonationApi = {
  impersonate: async (targetUserId: string, reason: string): Promise<ImpersonationResult> => {
    const { data } = await apiClient.post('/admin/impersonate', { targetUserId, reason });
    return data;
  },
};

// ─── Admin Plans API ───────────────────────────────────────────────────────────

export const adminPlansApi = {
  list: async (): Promise<AdminPlan[]> => {
    const { data } = await apiClient.get('/admin/plans');
    return data;
  },
};
