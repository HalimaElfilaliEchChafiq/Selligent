'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createSocketClient, destroySocketClient } from '@/lib/websocket-client';
import {
  fetchDashboard,
  fetchMetricHistory,
  type DashboardMetrics,
  type DashboardPeriod,
  type MetricSnapshot,
} from '@/lib/analytics-api';

// ─── useDashboard ─────────────────────────────────────────────────────────────

interface UseDashboardOptions {
  period?: DashboardPeriod;
  from?: string;
  to?: string;
  realtime?: boolean;
}

interface UseDashboardReturn {
  metrics: DashboardMetrics | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  isLive: boolean;
  lastUpdated: Date | null;
  refetch: () => void;
}

export function useDashboard({
  period = '30d',
  from,
  to,
  realtime = true,
}: UseDashboardOptions = {}): UseDashboardReturn {
  const queryClient = useQueryClient();
  const [isLive, setIsLive] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const socketRef = useRef<ReturnType<typeof createSocketClient> | null>(null);

  const queryKey = ['dashboard', period, from, to];

  const {
    data: metrics,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey,
    queryFn: () => fetchDashboard(period, from, to),
    staleTime: 60_000, // 60s — matches Redis TTL
    refetchInterval: realtime ? 5 * 60_000 : false, // poll every 5min as fallback
    retry: 2,
  });

  // ── WebSocket real-time updates ────────────────────────────────────────────
  useEffect(() => {
    if (!realtime) return;

    const socket = createSocketClient('/analytics');
    socketRef.current = socket;

    const handleConnect = () => setIsLive(true);
    const handleDisconnect = () => setIsLive(false);

    const handleMetricsUpdate = (payload: { metrics: DashboardMetrics; computedAt: string }) => {
      queryClient.setQueryData<DashboardMetrics>(queryKey, payload.metrics);
      setLastUpdated(new Date(payload.computedAt));
    };

    const handleSnapshotSaved = (payload: {
      metricName: string;
      value: number;
      timestamp: string;
    }) => {
      // Optimistically patch the relevant metric in the cached data
      queryClient.setQueryData<DashboardMetrics>(queryKey, (prev) => {
        if (!prev) return prev;
        return patchMetric(prev, payload.metricName, payload.value);
      });
      setLastUpdated(new Date(payload.timestamp));
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('metricsUpdate', handleMetricsUpdate);
    socket.on('snapshotSaved', handleSnapshotSaved);

    if (!socket.connected) socket.connect();

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('metricsUpdate', handleMetricsUpdate);
      socket.off('snapshotSaved', handleSnapshotSaved);
      destroySocketClient('/analytics');
    };
  }, [realtime]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    metrics,
    isLoading,
    isError,
    error: error as Error | null,
    isLive,
    lastUpdated,
    refetch,
  };
}

// ─── useMetricHistory ─────────────────────────────────────────────────────────

export function useMetricHistory(
  metricName: string,
  granularity: 'hour' | 'day' | 'week' | 'month' = 'day',
  from?: string,
  to?: string,
) {
  return useQuery<MetricSnapshot[]>({
    queryKey: ['metric-history', metricName, granularity, from, to],
    queryFn: () => fetchMetricHistory(metricName, granularity, from, to),
    staleTime: 5 * 60_000,
    enabled: Boolean(metricName),
  });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function patchMetric(prev: DashboardMetrics, metricName: string, value: number): DashboardMetrics {
  switch (metricName) {
    case 'visitors_count':
      return { ...prev, visitors: { count: value } };
    case 'conversations_count':
      return { ...prev, conversations: { count: value } };
    case 'prospects_count':
      return { ...prev, prospects: { ...prev.prospects, count: value } };
    case 'conversion_rate':
      return { ...prev, prospects: { ...prev.prospects, conversionRate: value } };
    case 'revenue_total':
      return { ...prev, revenue: { ...prev.revenue, total: value } };
    case 'pipeline_weighted_value':
      return { ...prev, pipeline: { weightedValue: value } };
    case 'ai_response_time_avg':
      return { ...prev, ai: { ...prev.ai, responseTimeAvg: value } };
    case 'ai_satisfaction_rate':
      return { ...prev, ai: { ...prev.ai, satisfactionRate: value } };
    default:
      return prev;
  }
}
