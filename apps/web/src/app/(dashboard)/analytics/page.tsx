'use client';

import { useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useDashboard, useMetricHistory } from '@/hooks/use-analytics';
import {
  exportAnalytics,
  downloadBlob,
  snapshotsToSeries,
  type DashboardPeriod,
} from '@/lib/analytics-api';
import { StatCard } from '@/components/analytics/stat-card';
import {
  TrendLineChart,
  MetricBarChart,
  DonutChart,
  PipelineFunnelChart,
  AiPerformanceCard,
} from '@/components/analytics/charts';
import { PeriodSelector, ExportToolbar, LiveBadge } from '@/components/analytics/dashboard-toolbar';

export default function AnalyticsPage() {
  const [period, setPeriod] = useState<DashboardPeriod>('30d');
  const [customFrom, setCustomFrom] = useState<string | undefined>();
  const [customTo, setCustomTo] = useState<string | undefined>();
  const [isExporting, setIsExporting] = useState(false);

  const { metrics, isLoading, isLive, lastUpdated } = useDashboard({
    period,
    from: customFrom,
    to: customTo,
    realtime: true,
  });

  // Metric history series
  const { data: visitorHistory } = useMetricHistory('visitors_count', 'day');
  const { data: conversationHistory } = useMetricHistory('conversations_count', 'day');
  const { data: revenueHistory } = useMetricHistory('revenue_total', 'day');
  const { data: prospectHistory } = useMetricHistory('prospects_count', 'day');

  const handlePeriodChange = useCallback((p: DashboardPeriod, from?: string, to?: string) => {
    setPeriod(p);
    setCustomFrom(from);
    setCustomTo(to);
  }, []);

  const handleExport = useCallback(
    async (format: 'csv' | 'pdf' | 'json') => {
      setIsExporting(true);
      try {
        const blob = await exportAnalytics(period, format);
        downloadBlob(blob, `analytics-${period}-${Date.now()}.${format}`);
      } finally {
        setIsExporting(false);
      }
    },
    [period],
  );

  // ── Derived chart data ────────────────────────────────────────────────────

  // Merge visitor + conversation history into multi-line trend
  const trendData = (() => {
    const visitors = snapshotsToSeries(visitorHistory ?? []);
    const conversations = snapshotsToSeries(conversationHistory ?? []);
    const dates = [
      ...new Set([...visitors.map((d) => d.date), ...conversations.map((d) => d.date)]),
    ].sort();
    return dates.map((date) => ({
      date,
      visitors: visitors.find((d) => d.date === date)?.value ?? 0,
      conversations: conversations.find((d) => d.date === date)?.value ?? 0,
    }));
  })();

  const revenueTrend = snapshotsToSeries(revenueHistory ?? []).map((d) => ({
    date: d.date,
    revenue: d.value,
  }));

  const conversionData = metrics
    ? [
        { date: 'Visitors', value: metrics.visitors.count },
        { date: 'Conversations', value: metrics.conversations.count },
        { date: 'Prospects', value: metrics.prospects.count },
        { date: 'Won', value: metrics.opportunities.won },
      ]
    : [];

  const pipelineFunnel = metrics
    ? [
        { name: 'Visitors', value: metrics.visitors.count },
        { name: 'Conversations', value: metrics.conversations.count },
        { name: 'Prospects', value: metrics.prospects.count },
        { name: 'Opportunities', value: metrics.opportunities.open + metrics.opportunities.won },
        { name: 'Won', value: metrics.opportunities.won },
      ]
    : [];

  const quoteComparison = metrics
    ? [
        { name: 'Draft', count: metrics.quotes.draft },
        { name: 'Sent', count: metrics.quotes.sent },
        { name: 'Accepted', count: metrics.quotes.accepted },
        { name: 'Rejected', count: metrics.quotes.rejected },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Analytics</h1>
          <p className="mt-0.5 text-sm text-[var(--color-text-muted)]">
            Deep-dive into sales performance, AI metrics, and pipeline health
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <LiveBadge isLive={isLive} lastUpdated={lastUpdated} />
          <ExportToolbar onExport={handleExport} isExporting={isExporting} />
        </div>
      </div>

      {/* ── Period selector ── */}
      <PeriodSelector value={period} onChange={handlePeriodChange} />

      {/* ── KPI stat cards ── */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Total Visitors"
          value={metrics?.visitors.count ?? 0}
          icon="👥"
          accent="blue"
          isLoading={isLoading}
          live={isLive}
        />
        <StatCard
          label="Conversations"
          value={metrics?.conversations.count ?? 0}
          icon="💬"
          accent="purple"
          isLoading={isLoading}
          live={isLive}
        />
        <StatCard
          label="Prospects"
          value={metrics?.prospects.count ?? 0}
          icon="🎯"
          accent="amber"
          isLoading={isLoading}
          live={isLive}
        />
        <StatCard
          label="Conversion Rate"
          value={metrics?.prospects.conversionRate ?? 0}
          icon="📈"
          format="percent"
          accent="emerald"
          isLoading={isLoading}
        />
      </div>

      {/* ── Trend line chart ── */}
      {trendData.length > 0 ? (
        <TrendLineChart
          data={trendData}
          lines={[
            { key: 'visitors', name: 'Visitors', color: '#3b82f6' },
            { key: 'conversations', name: 'Conversations', color: '#6046d1' },
          ]}
          title="Visitors & Conversations Trend"
          description="Daily breakdown over selected period"
          height={280}
          showArea={true}
        />
      ) : (
        <div className="flex h-[280px] items-center justify-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]">
          {isLoading ? (
            <div className="h-8 w-48 animate-pulse rounded-lg bg-[var(--color-border)]" />
          ) : (
            <p className="text-sm text-[var(--color-text-muted)]">
              No trend data available yet — metrics update every 5 minutes
            </p>
          )}
        </div>
      )}

      {/* ── Revenue chart ── */}
      {revenueTrend.length > 0 && (
        <TrendLineChart
          data={revenueTrend}
          lines={[{ key: 'revenue', name: 'Revenue ($)', color: '#10b981' }]}
          title="Revenue Trend"
          description="Accepted quote revenue over time"
          height={240}
          showArea={true}
        />
      )}

      {/* ── Conversion funnel + Quote bars ── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Pipeline funnel */}
        <PipelineFunnelChart
          data={pipelineFunnel}
          title="Sales Funnel"
          description="Visitor → Won conversion pipeline"
          height={300}
        />

        {/* Quote status comparison */}
        <MetricBarChart
          data={quoteComparison}
          bars={[{ key: 'count', name: 'Quotes', color: '#6046d1' }]}
          title="Quotes by Status"
          description="Breakdown across all quote states"
          height={300}
          layout="horizontal"
        />
      </div>

      {/* ── Conversion funnel bar (alternative view) ── */}
      <MetricBarChart
        data={conversionData.map((d) => ({ name: d.date, count: d.value }))}
        bars={[{ key: 'count', name: 'Count', color: '#6046d1' }]}
        title="Conversion Funnel Comparison"
        description="Stage-by-stage volume breakdown"
        height={220}
        layout="vertical"
      />

      {/* ── Appointments donut + AI performance ── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DonutChart
          data={
            metrics
              ? [
                  { name: 'Completed', value: metrics.appointments.completed, color: '#10b981' },
                  { name: 'Scheduled', value: metrics.appointments.scheduled, color: '#6046d1' },
                  { name: 'Cancelled', value: metrics.appointments.cancelled, color: '#f43f5e' },
                ].filter((d) => d.value > 0)
              : []
          }
          title="Appointments by Status"
          description="Meeting outcome distribution"
          innerLabel="Total"
          innerValue={metrics?.appointments.total ?? 0}
          height={280}
        />

        <AiPerformanceCard
          responseTime={metrics?.ai.responseTimeAvg ?? 0}
          satisfactionRate={metrics?.ai.satisfactionRate ?? 0}
          resolutionRate={metrics?.ai.resolutionRate ?? 0}
          isLoading={isLoading}
        />
      </div>

      {/* ── Revenue & pipeline stats ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Revenue (Accepted)"
          value={metrics?.revenue.total ?? 0}
          icon="💰"
          format="currency"
          accent="emerald"
          isLoading={isLoading}
        />
        <StatCard
          label="Pipeline Weighted Value"
          value={metrics?.pipeline.weightedValue ?? 0}
          icon="🔮"
          format="currency"
          accent="purple"
          isLoading={isLoading}
        />
        <StatCard
          label="Opportunities Won"
          value={metrics?.opportunities.won ?? 0}
          icon="🏆"
          accent="amber"
          isLoading={isLoading}
        />
      </div>
    </div>
  );
}
