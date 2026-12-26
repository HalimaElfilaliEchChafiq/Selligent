'use client';

import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Database,
  Zap,
  Layers,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Clock,
  Activity,
} from 'lucide-react';
import {
  adminMonitoringApi,
  type SystemHealth,
  type QueueStats,
  type ErrorRateSummary,
} from '@/lib/admin-api';
import { StatusBadge } from '@/components/admin/StatusBadge';

const ERROR_WINDOW_OPTIONS = [1, 6, 24, 48, 168];

function HealthBanner({ status }: { status: SystemHealth['status'] }) {
  const config = {
    healthy: {
      bg: 'hsl(142 71% 45% / 0.1)',
      border: 'hsl(142 71% 45% / 0.3)',
      color: 'hsl(142 71% 35%)',
      icon: CheckCircle2,
      label: 'All Systems Operational',
    },
    degraded: {
      bg: 'hsl(38 92% 50% / 0.1)',
      border: 'hsl(38 92% 50% / 0.3)',
      color: 'hsl(38 60% 38%)',
      icon: AlertTriangle,
      label: 'System Degraded — Some Issues Detected',
    },
    unhealthy: {
      bg: 'hsl(0 84% 60% / 0.1)',
      border: 'hsl(0 84% 60% / 0.3)',
      color: 'hsl(0 84% 45%)',
      icon: XCircle,
      label: 'System Unhealthy — Immediate Attention Required',
    },
  }[status];

  const Icon = config.icon;

  return (
    <div
      className="rounded-xl p-4 flex items-center gap-3"
      style={{ background: config.bg, border: `1px solid ${config.border}` }}
    >
      <Icon className="w-5 h-5 flex-shrink-0" style={{ color: config.color }} />
      <p className="text-sm font-semibold" style={{ color: config.color }}>
        {config.label}
      </p>
    </div>
  );
}

function ServiceCard({
  label,
  icon: Icon,
  status,
  latencyMs,
}: {
  label: string;
  icon: React.ElementType;
  status: 'up' | 'down' | 'degraded';
  latencyMs?: number;
}) {
  return (
    <div
      className="rounded-xl border p-5 flex items-center gap-4"
      style={{
        background: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <div
        className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
        style={{
          background:
            status === 'up'
              ? 'hsl(142 71% 45% / 0.12)'
              : status === 'degraded'
                ? 'hsl(38 92% 50% / 0.12)'
                : 'hsl(0 84% 60% / 0.12)',
          color:
            status === 'up'
              ? 'hsl(142 71% 45%)'
              : status === 'degraded'
                ? 'hsl(38 92% 50%)'
                : 'hsl(0 84% 60%)',
        }}
      >
        <Icon className="w-6 h-6" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
          {label}
        </p>
        {latencyMs !== undefined && (
          <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
            {latencyMs}ms latency
          </p>
        )}
      </div>
      <StatusBadge status={status} />
    </div>
  );
}

export default function MonitoringPage() {
  const [errorWindow, setErrorWindow] = useState(24);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
  const refreshInterval = useRef<NodeJS.Timeout | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [countdown, setCountdown] = useState(30);

  // ── Queries ────────────────────────────────────────────────────────────────
  const {
    data: health,
    isLoading: healthLoading,
    refetch: refetchHealth,
  } = useQuery({
    queryKey: ['admin-health'],
    queryFn: adminMonitoringApi.getHealth,
    refetchInterval: autoRefresh ? 30_000 : false,
    staleTime: 10_000,
  });

  const {
    data: queues,
    isLoading: queuesLoading,
    refetch: refetchQueues,
  } = useQuery({
    queryKey: ['admin-queues'],
    queryFn: adminMonitoringApi.getQueues,
    refetchInterval: autoRefresh ? 30_000 : false,
    staleTime: 10_000,
  });

  const {
    data: errors,
    isLoading: errorsLoading,
    refetch: refetchErrors,
  } = useQuery({
    queryKey: ['admin-errors', errorWindow],
    queryFn: () => adminMonitoringApi.getErrors(errorWindow),
    staleTime: 60_000,
  });

  // Auto-refresh countdown
  useEffect(() => {
    if (!autoRefresh) return;
    const tick = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          setLastRefresh(new Date());
          return 30;
        }
        return prev - 1;
      });
    }, 1_000);
    return () => clearInterval(tick);
  }, [autoRefresh]);

  const refetchAll = () => {
    void refetchHealth();
    void refetchQueues();
    void refetchErrors();
    setLastRefresh(new Date());
    setCountdown(30);
  };

  const queueTotal = (q: QueueStats, key: keyof QueueStats) => Math.max(0, Number(q[key]));

  return (
    <div className="space-y-6">
      {/* ─── Header ─── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
            System Monitoring
          </h1>
          <p
            className="mt-0.5 text-sm flex items-center gap-2"
            style={{ color: 'var(--color-text-muted)' }}
          >
            <Clock className="w-3.5 h-3.5" />
            Last refreshed at {lastRefresh.toLocaleTimeString()}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Auto-refresh toggle */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setAutoRefresh((v) => !v);
                setCountdown(30);
              }}
              className="relative w-9 h-5 rounded-full transition-colors"
              style={{ background: autoRefresh ? 'var(--color-primary)' : 'var(--color-border)' }}
            >
              <span
                className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform"
                style={{ left: autoRefresh ? '18px' : '2px' }}
              />
            </button>
            <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              {autoRefresh ? `Auto (${countdown}s)` : 'Manual'}
            </span>
          </div>

          <button
            onClick={refetchAll}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all"
            style={{
              border: '1px solid var(--color-border)',
              background: 'var(--color-surface)',
              color: 'var(--color-text)',
            }}
          >
            <RefreshCw
              className={`w-4 h-4 ${healthLoading || queuesLoading ? 'animate-spin' : ''}`}
            />
            Refresh Now
          </button>
        </div>
      </div>

      {/* ─── Overall status banner ─── */}
      {healthLoading ? (
        <div
          className="h-14 rounded-xl animate-pulse"
          style={{ background: 'var(--color-surface-2)' }}
        />
      ) : health ? (
        <HealthBanner status={health.status} />
      ) : null}

      {/* ─── Service health cards ─── */}
      <div>
        <p className="text-sm font-semibold mb-3" style={{ color: 'var(--color-text)' }}>
          Service Health
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {healthLoading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-24 rounded-xl animate-pulse"
                style={{ background: 'var(--color-surface-2)' }}
              />
            ))
          ) : health ? (
            <>
              <ServiceCard
                label="PostgreSQL Database"
                icon={Database}
                status={health.components.database.status}
                latencyMs={health.components.database.latencyMs}
              />
              <ServiceCard
                label="Redis Cache"
                icon={Zap}
                status={health.components.redis.status}
                latencyMs={health.components.redis.latencyMs}
              />
              <ServiceCard
                label="Job Queues"
                icon={Layers}
                status={health.components.queues.status}
                latencyMs={undefined}
              />
            </>
          ) : null}
        </div>

        {health && (
          <div className="grid grid-cols-2 sm:grid-cols-2 gap-4 mt-4">
            <div
              className="rounded-xl border p-4 text-center"
              style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
            >
              <p className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
                {health.components.queues.totalPending}
              </p>
              <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
                Jobs Pending
              </p>
            </div>
            <div
              className="rounded-xl border p-4 text-center"
              style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
            >
              <p
                className="text-2xl font-bold"
                style={{
                  color:
                    health.components.queues.totalFailed > 0
                      ? 'hsl(0 84% 55%)'
                      : 'var(--color-text)',
                }}
              >
                {health.components.queues.totalFailed}
              </p>
              <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
                Jobs Failed
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ─── Queue depth table ─── */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{
          background: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <p className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
            Queue Depths
          </p>
          <Activity className="w-4 h-4" style={{ color: 'var(--color-text-muted)' }} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr
                style={{
                  background: 'var(--color-surface-2)',
                  borderBottom: '1px solid var(--color-border)',
                }}
              >
                {['Queue', 'Waiting', 'Active', 'Completed', 'Failed', 'Delayed'].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-3 text-left text-xs font-semibold"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {queuesLoading
                ? Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      {Array.from({ length: 6 }).map((__, j) => (
                        <td key={j} className="px-4 py-3">
                          <div
                            className="h-4 rounded animate-pulse w-16"
                            style={{ background: 'var(--color-surface-2)' }}
                          />
                        </td>
                      ))}
                    </tr>
                  ))
                : (queues ?? []).map((q) => (
                    <tr
                      key={q.name}
                      style={{
                        borderBottom: '1px solid var(--color-border)',
                        background: 'var(--color-surface)',
                      }}
                    >
                      <td
                        className="px-4 py-3 font-mono text-xs font-semibold capitalize"
                        style={{ color: 'var(--color-text)' }}
                      >
                        {q.name}
                      </td>
                      <td
                        className="px-4 py-3"
                        style={{ color: q.waiting > 50 ? 'hsl(38 92% 45%)' : 'var(--color-text)' }}
                      >
                        {queueTotal(q, 'waiting')}
                      </td>
                      <td className="px-4 py-3" style={{ color: 'var(--color-text)' }}>
                        {queueTotal(q, 'active')}
                      </td>
                      <td className="px-4 py-3" style={{ color: 'hsl(142 71% 40%)' }}>
                        {queueTotal(q, 'completed')}
                      </td>
                      <td
                        className="px-4 py-3"
                        style={{ color: q.failed > 0 ? 'hsl(0 84% 55%)' : 'var(--color-text)' }}
                      >
                        {q.failed < 0 ? 'N/A' : queueTotal(q, 'failed')}
                      </td>
                      <td
                        className="px-4 py-3"
                        style={{ color: q.delayed > 0 ? 'hsl(220 90% 55%)' : 'var(--color-text)' }}
                      >
                        {queueTotal(q, 'delayed')}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── Error rates ─── */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{
          background: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-4"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <p className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
            Error Rate Analysis
          </p>
          <div className="flex items-center gap-2">
            <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              Window:
            </span>
            <div className="flex gap-1">
              {ERROR_WINDOW_OPTIONS.map((h) => (
                <button
                  key={h}
                  onClick={() => setErrorWindow(h)}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium transition-colors"
                  style={{
                    background:
                      errorWindow === h ? 'var(--color-primary)' : 'var(--color-surface-2)',
                    color: errorWindow === h ? 'white' : 'var(--color-text-muted)',
                    border: `1px solid ${errorWindow === h ? 'var(--color-primary)' : 'var(--color-border)'}`,
                  }}
                >
                  {h < 24 ? `${h}h` : h === 168 ? '7d' : `${h}h`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-5">
          {errorsLoading ? (
            <div
              className="h-32 rounded-lg animate-pulse"
              style={{ background: 'var(--color-surface-2)' }}
            />
          ) : errors ? (
            <div className="space-y-5">
              {/* Summary */}
              <div className="flex items-center gap-6">
                <div>
                  <p
                    className="text-3xl font-bold"
                    style={{
                      color: errors.totalErrors > 0 ? 'hsl(0 84% 55%)' : 'var(--color-text)',
                    }}
                  >
                    {errors.totalErrors}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                    Total errors ({errors.period})
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                {/* Top error actions */}
                <div>
                  <p className="text-xs font-semibold mb-3" style={{ color: 'var(--color-text)' }}>
                    Top Error Actions
                  </p>
                  {errors.byAction.length === 0 ? (
                    <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                      No errors in this period 🎉
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {errors.byAction.slice(0, 8).map((entry) => {
                        const pct =
                          errors.totalErrors > 0 ? (entry.count / errors.totalErrors) * 100 : 0;
                        return (
                          <div key={entry.action}>
                            <div className="flex items-center justify-between mb-1">
                              <span
                                className="text-xs font-mono"
                                style={{ color: 'var(--color-text)' }}
                              >
                                {entry.action}
                              </span>
                              <span
                                className="text-xs font-semibold"
                                style={{ color: 'hsl(0 84% 55%)' }}
                              >
                                {entry.count}
                              </span>
                            </div>
                            <div
                              className="h-1.5 rounded-full overflow-hidden"
                              style={{ background: 'var(--color-surface-2)' }}
                            >
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${pct}%`, background: 'hsl(0 84% 60%)' }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Top affected tenants */}
                <div>
                  <p className="text-xs font-semibold mb-3" style={{ color: 'var(--color-text)' }}>
                    Top Affected Tenants
                  </p>
                  {errors.topAffectedTenants.length === 0 ? (
                    <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                      No affected tenants.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {errors.topAffectedTenants.map((entry, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between py-2 px-3 rounded-lg"
                          style={{ background: 'var(--color-surface-2)' }}
                        >
                          <span
                            className="text-xs font-mono"
                            style={{ color: 'var(--color-text)' }}
                          >
                            {entry.tenantId ? entry.tenantId.slice(0, 12) + '…' : 'system'}
                          </span>
                          <span className="text-xs font-bold" style={{ color: 'hsl(0 84% 55%)' }}>
                            {entry.count} errors
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
