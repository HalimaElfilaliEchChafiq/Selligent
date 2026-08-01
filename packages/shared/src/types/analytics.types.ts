/**
 * Analytics and dashboard metric types shared between backend and frontend.
 */

/** Time range granularity for analytics queries */
export enum AnalyticsPeriod {
  TODAY = 'TODAY',
  YESTERDAY = 'YESTERDAY',
  LAST_7_DAYS = 'LAST_7_DAYS',
  LAST_30_DAYS = 'LAST_30_DAYS',
  LAST_90_DAYS = 'LAST_90_DAYS',
  THIS_MONTH = 'THIS_MONTH',
  LAST_MONTH = 'LAST_MONTH',
  CUSTOM = 'CUSTOM',
}

/** KPI card metric */
export interface KpiMetric {
  label: string;
  value: number;
  previousValue?: number;
  changePercent?: number;
  trend?: 'up' | 'down' | 'neutral';
  unit?: string;
  prefix?: string;
}

/** Time series data point */
export interface TimeSeriesPoint {
  date: string;
  value: number;
  label?: string;
}

/** Dashboard overview metrics */
export interface DashboardMetrics {
  totalProspects: KpiMetric;
  newProspects: KpiMetric;
  totalConversations: KpiMetric;
  activeConversations: KpiMetric;
  conversionRate: KpiMetric;
  averageResponseTime: KpiMetric;
  totalRevenuePipeline: KpiMetric;
  acceptedQuotes: KpiMetric;
}

/** Prospects analytics breakdown */
export interface ProspectAnalytics {
  byStatus: Array<{ status: string; count: number; percentage: number }>;
  bySource: Array<{ source: string; count: number; percentage: number }>;
  byCountry: Array<{ country: string; count: number }>;
  trend: TimeSeriesPoint[];
}

/** Conversation analytics breakdown */
export interface ConversationAnalytics {
  byChannel: Array<{ channel: string; count: number; percentage: number }>;
  byStatus: Array<{ status: string; count: number; percentage: number }>;
  averageDuration: number;
  trend: TimeSeriesPoint[];
  topTopics: Array<{ topic: string; count: number }>;
}

/** Revenue analytics */
export interface RevenueAnalytics {
  totalPipeline: number;
  wonRevenue: number;
  lostRevenue: number;
  byProduct: Array<{ product: string; revenue: number }>;
  trend: TimeSeriesPoint[];
}

/** Analytics query parameters */
export interface AnalyticsQuery {
  period: AnalyticsPeriod;
  startDate?: string;
  endDate?: string;
  timezone?: string;
}
