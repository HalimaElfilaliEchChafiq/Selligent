'use client';

import type { Metadata } from 'next';
import { useQuery } from '@tanstack/react-query';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  Building2,
  Users,
  TrendingUp,
  DollarSign,
  Activity,
  UserCheck,
  MessageSquare,
  PercentSquare,
  RefreshCw,
} from 'lucide-react';
import { adminStatsApi } from '@/lib/admin-api';
import { StatCard } from '@/components/admin/StatCard';

const CHART_COLORS = [
  'hsl(258 90% 66%)',
  'hsl(142 71% 45%)',
  'hsl(220 90% 60%)',
  'hsl(38 92% 50%)',
  'hsl(280 90% 66%)',
];

const fmt = (n: number, opts?: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat('en-US', opts).format(n);

const fmtCurrency = (n: number) =>
  fmt(n, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export default function AdminDashboardPage() {
  const {
    data: stats,
    isLoading: statsLoading,
    refetch: refetchStats,
    dataUpdatedAt,
  } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: adminStatsApi.getGlobal,
    staleTime: 60_000,
  });

  const { data: revenue, isLoading: revenueLoading } = useQuery({
    queryKey: ['admin-revenue'],
    queryFn: adminStatsApi.getRevenue,
    staleTime: 60_000,
  });

  const { data: tenantGrowth, isLoading: growthLoading } = useQuery({
    queryKey: ['admin-tenant-growth'],
    queryFn: adminStatsApi.getTenantGrowth,
    staleTime: 60_000,
  });

  const lastUpdated = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString() : null;

  const tenantDelta =
    stats && stats.tenants.newLastMonth > 0
      ? ((stats.tenants.newThisMonth - stats.tenants.newLastMonth) / stats.tenants.newLastMonth) *
        100
      : 0;

  const pieData = stats
    ? Object.entries(stats.revenue.byPlanTier).map(([tier, v]) => ({
        name: tier,
        value: v.mrr,
        count: v.count,
      }))
    : [];

  return (
    <div className="space-y-6">
      {/* ─── Page header ─── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
            Platform Overview
          </h1>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--color-text-muted)' }}>
            Global metrics across all tenants and users
            {lastUpdated && ` · Last updated ${lastUpdated}`}
          </p>
        </div>
        <button
          onClick={() => refetchStats()}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all"
          style={{
            border: '1px solid var(--color-border)',
            background: 'var(--color-surface)',
            color: 'var(--color-text)',
          }}
        >
          <RefreshCw className={`w-4 h-4 ${statsLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* ─── KPI Cards ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Tenants"
          value={statsLoading ? '…' : fmt(stats?.tenants.total ?? 0)}
          icon={Building2}
          delta={tenantDelta}
          deltaLabel="vs last month"
          color="258 90% 66%"
        />
        <StatCard
          label="Active Users (30d)"
          value={statsLoading ? '…' : fmt(stats?.users.activeThisMonth ?? 0)}
          icon={UserCheck}
          color="142 71% 45%"
        />
        <StatCard
          label="Monthly Recurring Revenue"
          value={statsLoading ? '…' : fmtCurrency(stats?.revenue.mrr ?? 0)}
          icon={DollarSign}
          color="38 92% 50%"
        />
        <StatCard
          label="Annual Recurring Revenue"
          value={statsLoading ? '…' : fmtCurrency(stats?.revenue.arr ?? 0)}
          icon={TrendingUp}
          color="220 90% 60%"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Active Tenants"
          value={statsLoading ? '…' : fmt(stats?.tenants.active ?? 0)}
          icon={Building2}
          color="142 71% 45%"
        />
        <StatCard
          label="Suspended Tenants"
          value={statsLoading ? '…' : fmt(stats?.tenants.suspended ?? 0)}
          icon={Activity}
          color="38 92% 50%"
        />
        <StatCard
          label="Conversations (This Month)"
          value={statsLoading ? '…' : fmt(stats?.conversations.thisMonth ?? 0)}
          icon={MessageSquare}
          color="258 90% 66%"
        />
        <StatCard
          label="Churn Rate"
          value={statsLoading ? '…' : (stats?.churn.churnRate ?? 0)}
          icon={PercentSquare}
          suffix="%"
          color="0 84% 60%"
        />
      </div>

      {/* ─── Charts Row 1 ─── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* MRR Trend */}
        <div
          className="rounded-xl border p-6"
          style={{
            background: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div className="flex items-center justify-between mb-5">
            <div>
              <p className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
                MRR Trend
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                Monthly recurring revenue (last 12 months)
              </p>
            </div>
          </div>
          {revenueLoading ? (
            <div
              className="h-56 rounded-lg animate-pulse"
              style={{ background: 'var(--color-surface-2)' }}
            />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={revenue?.byMonth ?? []}>
                <defs>
                  <linearGradient id="mrrGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(258 90% 66%)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(258 90% 66%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  contentStyle={{
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '8px',
                    fontSize: 12,
                  }}
                  formatter={(v: unknown) => [fmtCurrency(Number(v)), 'MRR']}
                />
                <Area
                  type="monotone"
                  dataKey="mrr"
                  stroke="hsl(258 90% 66%)"
                  strokeWidth={2}
                  fill="url(#mrrGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Revenue by Plan Pie */}
        <div
          className="rounded-xl border p-6"
          style={{
            background: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div className="mb-5">
            <p className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
              Revenue by Plan Tier
            </p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
              Active & trialing subscriptions only
            </p>
          </div>

          {statsLoading ? (
            <div
              className="h-56 rounded-lg animate-pulse"
              style={{ background: 'var(--color-surface-2)' }}
            />
          ) : pieData.length === 0 ? (
            <div
              className="h-56 flex items-center justify-center rounded-lg"
              style={{ background: 'var(--color-surface-2)', color: 'var(--color-text-muted)' }}
            >
              <p className="text-sm">No active subscriptions</p>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <ResponsiveContainer width="50%" height={200}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {pieData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '8px',
                      fontSize: 12,
                    }}
                    formatter={(v: unknown) => [fmtCurrency(Number(v)), 'MRR']}
                  />
                </PieChart>
              </ResponsiveContainer>

              <div className="flex-1 space-y-2">
                {pieData.map((entry, i) => (
                  <div key={entry.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                        style={{ background: CHART_COLORS[i % CHART_COLORS.length] }}
                      />
                      <span className="text-xs capitalize" style={{ color: 'var(--color-text)' }}>
                        {entry.name}
                      </span>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold" style={{ color: 'var(--color-text)' }}>
                        {fmtCurrency(entry.value)}
                      </p>
                      <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                        {entry.count} tenants
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─── Charts Row 2 ─── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Tenant Growth */}
        <div
          className="rounded-xl border p-6"
          style={{
            background: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div className="mb-5">
            <p className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
              Tenant Growth
            </p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
              New tenants per month (last 12 months)
            </p>
          </div>
          {growthLoading ? (
            <div
              className="h-56 rounded-lg animate-pulse"
              style={{ background: 'var(--color-surface-2)' }}
            />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={tenantGrowth ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '8px',
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="newTenants"
                  name="New Tenants"
                  fill="hsl(258 90% 66%)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="cumulative"
                  name="Cumulative"
                  fill="hsl(258 90% 66% / 0.2)"
                  radius={[4, 4, 0, 0]}
                />
                <Legend wrapperStyle={{ fontSize: 12, color: 'var(--color-text-muted)' }} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Subscriptions Trend */}
        <div
          className="rounded-xl border p-6"
          style={{
            background: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div className="mb-5">
            <p className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
              Subscriptions — New vs Cancelled
            </p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
              Monthly new and cancelled subscriptions (last 12 months)
            </p>
          </div>
          {revenueLoading ? (
            <div
              className="h-56 rounded-lg animate-pulse"
              style={{ background: 'var(--color-surface-2)' }}
            />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={revenue?.byMonth ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '8px',
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="newSubscriptions"
                  name="New"
                  fill="hsl(142 71% 45%)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="cancelled"
                  name="Cancelled"
                  fill="hsl(0 84% 60%)"
                  radius={[4, 4, 0, 0]}
                />
                <Legend wrapperStyle={{ fontSize: 12, color: 'var(--color-text-muted)' }} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* ─── Quick Stats by Plan ─── */}
      {stats && Object.keys(stats.revenue.byPlanTier).length > 0 && (
        <div
          className="rounded-xl border p-6"
          style={{
            background: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <p className="text-sm font-semibold mb-4" style={{ color: 'var(--color-text)' }}>
            Plan Distribution
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                  {['Plan Tier', 'Active Tenants', 'MRR Contribution', 'Avg MRR / Tenant'].map(
                    (h) => (
                      <th
                        key={h}
                        className="py-2 px-3 text-left text-xs font-semibold"
                        style={{ color: 'var(--color-text-muted)' }}
                      >
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {Object.entries(stats.revenue.byPlanTier).map(([tier, val], i) => (
                  <tr
                    key={tier}
                    style={{
                      borderBottom: '1px solid var(--color-border)',
                      background: i % 2 === 0 ? 'transparent' : 'var(--color-surface-2)',
                    }}
                  >
                    <td
                      className="py-2.5 px-3 capitalize font-medium"
                      style={{ color: 'var(--color-text)' }}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ background: CHART_COLORS[i % CHART_COLORS.length] }}
                        />
                        {tier}
                      </div>
                    </td>
                    <td className="py-2.5 px-3" style={{ color: 'var(--color-text)' }}>
                      {fmt(val.count)}
                    </td>
                    <td className="py-2.5 px-3" style={{ color: 'var(--color-text)' }}>
                      {fmtCurrency(val.mrr)}
                    </td>
                    <td className="py-2.5 px-3" style={{ color: 'var(--color-text)' }}>
                      {val.count > 0 ? fmtCurrency(val.mrr / val.count) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Active subscriptions summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Users"
          value={statsLoading ? '…' : fmt(stats?.users.total ?? 0)}
          icon={Users}
          color="258 90% 66%"
        />
        <StatCard
          label="Active Subscriptions"
          value={statsLoading ? '…' : fmt(stats?.revenue.activeSubscriptions ?? 0)}
          icon={TrendingUp}
          color="142 71% 45%"
        />
        <StatCard
          label="Churned This Month"
          value={statsLoading ? '…' : fmt(stats?.churn.cancelledThisMonth ?? 0)}
          icon={Activity}
          color="0 84% 60%"
        />
      </div>
    </div>
  );
}
