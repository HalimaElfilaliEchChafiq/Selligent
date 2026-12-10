'use client';

import { useState, useCallback } from 'react';
import { useDashboard } from '@/hooks/use-analytics';
import { exportAnalytics, downloadBlob, type DashboardPeriod } from '@/lib/analytics-api';
import { StatCard } from '@/components/analytics/stat-card';
import { DonutChart, AiPerformanceCard, MetricBarChart } from '@/components/analytics/charts';
import { PeriodSelector, ExportToolbar, LiveBadge } from '@/components/analytics/dashboard-toolbar';

export default function OverviewDashboard() {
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
        downloadBlob(blob, `dashboard-${period}-${Date.now()}.${format}`);
      } finally {
        setIsExporting(false);
      }
    },
    [period],
  );

  // ── Derived chart data ────────────────────────────────────────────────────

  const quoteDistribution = metrics
    ? [
        { name: 'Accepted', value: metrics.quotes.accepted, color: '#10b981' },
        { name: 'Sent', value: metrics.quotes.sent, color: '#6046d1' },
        { name: 'Draft', value: metrics.quotes.draft, color: '#6b7280' },
        { name: 'Rejected', value: metrics.quotes.rejected, color: '#f43f5e' },
      ].filter((d) => d.value > 0)
    : [];

  const appointmentDistribution = metrics
    ? [
        { name: 'Completed', value: metrics.appointments.completed, color: '#10b981' },
        { name: 'Scheduled', value: metrics.appointments.scheduled, color: '#6046d1' },
        { name: 'Cancelled', value: metrics.appointments.cancelled, color: '#f43f5e' },
      ].filter((d) => d.value > 0)
    : [];

  const opportunityData = metrics
    ? [
        { name: 'Won', value: metrics.opportunities.won },
        { name: 'Open', value: metrics.opportunities.open },
        { name: 'Lost', value: metrics.opportunities.lost },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Overview</h1>
          <p className="mt-0.5 text-sm text-[var(--color-text-muted)]">
            Your business at a glance — powered by real-time data
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <LiveBadge isLive={isLive} lastUpdated={lastUpdated} />
          <ExportToolbar onExport={handleExport} isExporting={isExporting} />
        </div>
      </div>

      {/* ── Period selector ── */}
      <PeriodSelector value={period} onChange={handlePeriodChange} />

      {/* ── Stat cards ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Visitors"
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

      {/* ── Revenue + Pipeline ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard
          label="Revenue (Accepted Quotes)"
          value={metrics?.revenue.total ?? 0}
          icon="💰"
          format="currency"
          currency={metrics?.revenue.currency}
          accent="emerald"
          isLoading={isLoading}
        />
        <StatCard
          label="Weighted Pipeline"
          value={metrics?.pipeline.weightedValue ?? 0}
          icon="🔮"
          format="currency"
          currency={metrics?.revenue.currency}
          accent="purple"
          isLoading={isLoading}
        />
      </div>

      {/* ── Charts row ── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Quote distribution */}
        <DonutChart
          data={quoteDistribution}
          title="Quotes by Status"
          description="Distribution of quote outcomes"
          innerLabel="Quotes"
          innerValue={metrics?.quotes.total ?? 0}
          height={240}
        />

        {/* Appointment distribution */}
        <DonutChart
          data={appointmentDistribution}
          title="Appointments"
          description="Booking outcomes"
          innerLabel="Total"
          innerValue={metrics?.appointments.total ?? 0}
          height={240}
        />

        {/* Opportunities bar */}
        <MetricBarChart
          data={opportunityData}
          bars={[{ key: 'value', name: 'Count', color: '#6046d1' }]}
          title="Opportunities"
          description="Win / Open / Lost"
          height={240}
        />
      </div>

      {/* ── AI Performance ── */}
      <AiPerformanceCard
        responseTime={metrics?.ai.responseTimeAvg ?? 0}
        satisfactionRate={metrics?.ai.satisfactionRate ?? 0}
        resolutionRate={metrics?.ai.resolutionRate ?? 0}
        isLoading={isLoading}
      />
    </div>
  );
}
