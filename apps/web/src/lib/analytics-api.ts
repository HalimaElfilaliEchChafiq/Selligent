/**
 * analytics-api.ts — API client for the analytics & dashboard module.
 */
import { apiClient } from './api-client';

// ─── Types ────────────────────────────────────────────────────────────────────

export type DashboardPeriod = 'today' | '7d' | '30d' | '90d' | '1y' | 'custom';
export type ExportFormat = 'json' | 'csv' | 'pdf';

export interface DashboardMetrics {
  period: { from: string; to: string };
  visitors: { count: number };
  conversations: { count: number };
  prospects: { count: number; conversionRate: number };
  quotes: { total: number; draft: number; sent: number; accepted: number; rejected: number };
  appointments: { total: number; scheduled: number; completed: number; cancelled: number };
  revenue: { total: number; currency: string };
  pipeline: { weightedValue: number };
  opportunities: { open: number; won: number; lost: number };
  ai: { responseTimeAvg: number; satisfactionRate: number; resolutionRate: number };
  computedAt: string;
}

export interface MetricSnapshot {
  id: string;
  metricName: string;
  granularity: string;
  periodStart: string;
  periodEnd: string;
  value: number;
  count: number;
}

export interface MetricHistoryPoint {
  date: string;
  value: number;
}

export interface GlobalDashboard {
  tenants: number;
  totalProspects: number;
  totalConversations: number;
  totalRevenue: number;
  activeToday: number;
  topTenants: Array<{ tenantId: string; conversations: number }>;
}

// ─── API functions ────────────────────────────────────────────────────────────

export async function fetchDashboard(
  period: DashboardPeriod,
  from?: string,
  to?: string,
): Promise<DashboardMetrics> {
  const params: Record<string, string> = { period };
  if (from) params['from'] = from;
  if (to) params['to'] = to;
  const { data } = await apiClient.get<DashboardMetrics>('/analytics/dashboard', { params });
  return data;
}

export async function fetchMetricHistory(
  name: string,
  granularity: 'hour' | 'day' | 'week' | 'month' = 'day',
  from?: string,
  to?: string,
): Promise<MetricSnapshot[]> {
  const params: Record<string, string> = { granularity };
  if (from) params['from'] = from;
  if (to) params['to'] = to;
  const { data } = await apiClient.get<MetricSnapshot[]>(`/analytics/metrics/${name}/history`, {
    params,
  });
  return data;
}

export async function fetchGlobalDashboard(period: DashboardPeriod): Promise<GlobalDashboard> {
  const { data } = await apiClient.get<GlobalDashboard>('/analytics/dashboard/global', {
    params: { period },
  });
  return data;
}

export async function exportAnalytics(
  period: DashboardPeriod,
  format: ExportFormat,
  metrics?: string,
): Promise<Blob> {
  const params: Record<string, string> = { period, format };
  if (metrics) params['metrics'] = metrics;
  const { data } = await apiClient.get<Blob>('/analytics/export', {
    params,
    responseType: 'blob',
  });
  return data;
}

export async function trackEvent(
  type: string,
  properties?: Record<string, unknown>,
): Promise<void> {
  await apiClient.post(`/analytics/events/${type}`, { properties });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Convert MetricSnapshot[] to chart-friendly [{date, value}] */
export function snapshotsToSeries(snapshots: MetricSnapshot[]): MetricHistoryPoint[] {
  return snapshots.map((s) => ({
    date: new Date(s.periodStart).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    value: Number(s.value),
  }));
}

/** Trigger a file download from a Blob */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
