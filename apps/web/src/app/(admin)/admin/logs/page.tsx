'use client';

import { useState, useCallback, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  X,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Filter,
  AlertCircle,
  Info,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { format } from 'date-fns';
import { apiClient } from '@/lib/api-client';
import type { AuditLogEntry, PaginatedResult } from '@/lib/admin-api';

// System logs viewer — reads from the global audit log endpoint
// GET /admin/support/tenants/:id/audit-log (per-tenant)
// For global logs we read across tenants without a specific tenant filter.

interface LogFilters {
  search: string;
  tenantId: string;
  page: number;
  pageSize: number;
}

const SEVERITY_LEVELS = ['all', 'error', 'warning', 'info'] as const;
type Severity = (typeof SEVERITY_LEVELS)[number];

function getSeverity(action: string): Severity {
  if (action.includes('.failed') || action.includes('.error') || action.includes('blocked'))
    return 'error';
  if (action.includes('.warn') || action.includes('suspended') || action.includes('purge'))
    return 'warning';
  return 'info';
}

const SEVERITY_CONFIG: Record<
  Severity,
  { icon: React.ElementType; color: string; bg: string; label: string }
> = {
  all: { icon: Info, color: 'var(--color-text-muted)', bg: 'transparent', label: 'All' },
  info: { icon: Info, color: 'hsl(220 90% 55%)', bg: 'hsl(220 90% 60% / 0.1)', label: 'Info' },
  warning: {
    icon: AlertTriangle,
    color: 'hsl(38 92% 45%)',
    bg: 'hsl(38 92% 50% / 0.1)',
    label: 'Warning',
  },
  error: { icon: AlertCircle, color: 'hsl(0 84% 55%)', bg: 'hsl(0 84% 60% / 0.1)', label: 'Error' },
};

// Fetch global audit logs by using monitoring errors endpoint as approximation
// Since there's no global audit log endpoint, we read from monitoring/errors and also
// allow per-tenant filtering
async function fetchGlobalLogs(filters: LogFilters): Promise<PaginatedResult<AuditLogEntry>> {
  const params: Record<string, string | number> = {
    page: filters.page,
    pageSize: filters.pageSize,
  };

  if (filters.tenantId) {
    const { data } = await apiClient.get<PaginatedResult<AuditLogEntry>>(
      `/admin/support/tenants/${filters.tenantId}/audit-log`,
      { params },
    );
    return data;
  }

  // Fallback: empty result when no tenant selected (no global endpoint)
  return { data: [], total: 0, page: filters.page, pageSize: filters.pageSize, totalPages: 0 };
}

export default function SystemLogsPage() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [tenantId, setTenantId] = useState('');
  const [severity, setSeverity] = useState<Severity>('all');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const searchRef = useRef<NodeJS.Timeout | null>(null);

  const filters: LogFilters = {
    search: debouncedSearch,
    tenantId,
    page,
    pageSize: 50,
  };

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['system-logs', filters],
    queryFn: () => fetchGlobalLogs(filters),
    staleTime: 30_000,
  });

  const handleSearchChange = useCallback((val: string) => {
    setSearch(val);
    if (searchRef.current) clearTimeout(searchRef.current);
    searchRef.current = setTimeout(() => {
      setDebouncedSearch(val);
      setPage(1);
    }, 300);
  }, []);

  // Filter by severity client-side (API doesn't expose severity filter)
  const filteredLogs = (data?.data ?? []).filter((entry) => {
    if (severity !== 'all' && getSeverity(entry.action) !== severity) return false;
    if (debouncedSearch && !entry.action.toLowerCase().includes(debouncedSearch.toLowerCase()))
      return false;
    return true;
  });

  const totalPages = data?.totalPages ?? 0;

  return (
    <div className="space-y-6">
      {/* ─── Header ─── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
            System Logs
          </h1>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--color-text-muted)' }}>
            Platform-wide audit trail — enter a Tenant ID to view their logs
          </p>
        </div>
        <button
          onClick={() => void refetch()}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all"
          style={{
            border: '1px solid var(--color-border)',
            background: 'var(--color-surface)',
            color: 'var(--color-text)',
          }}
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* ─── Filters ─── */}
      <div
        className="rounded-xl border p-4 space-y-3"
        style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
      >
        <div className="flex flex-wrap gap-3">
          {/* Search */}
          <div
            className="flex items-center gap-2 flex-1 min-w-[200px] px-3 py-2 rounded-lg"
            style={{
              border: '1px solid var(--color-border)',
              background: 'var(--color-surface-2)',
            }}
          >
            <Search
              className="w-4 h-4 flex-shrink-0"
              style={{ color: 'var(--color-text-muted)' }}
            />
            <input
              type="text"
              placeholder="Filter by action name…"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="flex-1 bg-transparent text-sm outline-none"
              style={{ color: 'var(--color-text)' }}
            />
            {search && (
              <button onClick={() => handleSearchChange('')}>
                <X className="w-3.5 h-3.5" style={{ color: 'var(--color-text-muted)' }} />
              </button>
            )}
          </div>

          {/* Tenant ID */}
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-lg"
            style={{
              border: '1px solid var(--color-border)',
              background: 'var(--color-surface-2)',
              minWidth: 260,
            }}
          >
            <Filter
              className="w-4 h-4 flex-shrink-0"
              style={{ color: 'var(--color-text-muted)' }}
            />
            <input
              type="text"
              placeholder="Tenant UUID (required)…"
              value={tenantId}
              onChange={(e) => {
                setTenantId(e.target.value);
                setPage(1);
              }}
              className="flex-1 bg-transparent text-sm outline-none font-mono"
              style={{ color: 'var(--color-text)' }}
            />
            {tenantId && (
              <button
                onClick={() => {
                  setTenantId('');
                  setPage(1);
                }}
              >
                <X className="w-3.5 h-3.5" style={{ color: 'var(--color-text-muted)' }} />
              </button>
            )}
          </div>
        </div>

        {/* Severity buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-medium" style={{ color: 'var(--color-text-muted)' }}>
            Severity:
          </span>
          {SEVERITY_LEVELS.map((level) => {
            const cfg = SEVERITY_CONFIG[level];
            const Icon = cfg.icon;
            return (
              <button
                key={level}
                onClick={() => setSeverity(level)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                style={{
                  background: severity === level ? cfg.bg : 'var(--color-surface-2)',
                  color: severity === level ? cfg.color : 'var(--color-text-muted)',
                  border: `1px solid ${severity === level ? cfg.color + '40' : 'var(--color-border)'}`,
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                {cfg.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── Prompt if no tenant ─── */}
      {!tenantId && (
        <div
          className="rounded-xl border-2 border-dashed p-12 text-center"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <Filter className="w-10 h-10 mx-auto mb-3" style={{ color: 'var(--color-text-muted)' }} />
          <p className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>
            Enter a Tenant UUID above to view their audit logs
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
            You can find tenant IDs on the Tenants page → copy from the tenant detail page.
          </p>
        </div>
      )}

      {/* ─── Log entries ─── */}
      {tenantId && (
        <div
          className="rounded-xl border overflow-hidden"
          style={{
            background: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          {/* Table header */}
          <div
            className="grid text-xs font-semibold px-4 py-3 border-b"
            style={{
              gridTemplateColumns: '160px 1fr 160px 120px 60px',
              background: 'var(--color-surface-2)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text-muted)',
            }}
          >
            <span>Time</span>
            <span>Action</span>
            <span>Actor ID</span>
            <span>IP Address</span>
            <span></span>
          </div>

          {/* Rows */}
          <div>
            {isLoading ? (
              Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className="flex gap-4 px-4 py-3 animate-pulse border-b"
                  style={{ borderColor: 'var(--color-border)' }}
                >
                  {[120, 300, 120, 80].map((w, j) => (
                    <div
                      key={j}
                      className="h-4 rounded"
                      style={{ width: w, background: 'var(--color-surface-2)' }}
                    />
                  ))}
                </div>
              ))
            ) : filteredLogs.length === 0 ? (
              <div className="py-16 text-center" style={{ color: 'var(--color-text-muted)' }}>
                No log entries match your filters.
              </div>
            ) : (
              filteredLogs.map((entry) => {
                const sev = getSeverity(entry.action);
                const cfg = SEVERITY_CONFIG[sev];
                const Icon = cfg.icon;
                const isExpanded = expandedId === entry.id;

                return (
                  <div key={entry.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <div
                      className="grid items-center px-4 py-3 cursor-pointer transition-colors"
                      style={{
                        gridTemplateColumns: '160px 1fr 160px 120px 60px',
                        background: isExpanded ? 'var(--color-surface-2)' : 'var(--color-surface)',
                      }}
                      onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                      onMouseEnter={(e) => {
                        if (!isExpanded)
                          (e.currentTarget as HTMLElement).style.background =
                            'var(--color-surface-2)';
                      }}
                      onMouseLeave={(e) => {
                        if (!isExpanded)
                          (e.currentTarget as HTMLElement).style.background =
                            'var(--color-surface)';
                      }}
                    >
                      {/* Timestamp */}
                      <div className="flex items-center gap-1.5">
                        <Clock
                          className="w-3 h-3 flex-shrink-0"
                          style={{ color: 'var(--color-text-muted)' }}
                        />
                        <span
                          className="text-xs font-mono"
                          style={{ color: 'var(--color-text-muted)' }}
                        >
                          {format(new Date(entry.createdAt), 'MMM d HH:mm:ss')}
                        </span>
                      </div>

                      {/* Action */}
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className="w-5 h-5 rounded flex items-center justify-center flex-shrink-0"
                          style={{ background: cfg.bg }}
                        >
                          <Icon className="w-3 h-3" style={{ color: cfg.color }} />
                        </div>
                        <span
                          className="text-xs font-mono font-medium truncate"
                          style={{ color: sev === 'error' ? cfg.color : 'var(--color-text)' }}
                        >
                          {entry.action}
                        </span>
                      </div>

                      {/* Actor */}
                      <span
                        className="text-xs font-mono"
                        style={{ color: 'var(--color-text-muted)' }}
                      >
                        {entry.actorId ? entry.actorId.slice(0, 12) + '…' : 'system'}
                      </span>

                      {/* IP */}
                      <span
                        className="text-xs font-mono"
                        style={{ color: 'var(--color-text-muted)' }}
                      >
                        {entry.ipAddress ?? '—'}
                      </span>

                      {/* Expand */}
                      <div className="flex justify-end">
                        {isExpanded ? (
                          <ChevronDown
                            className="w-4 h-4"
                            style={{ color: 'var(--color-text-muted)' }}
                          />
                        ) : (
                          <ChevronRight
                            className="w-4 h-4"
                            style={{ color: 'var(--color-text-muted)' }}
                          />
                        )}
                      </div>
                    </div>

                    {/* Expanded metadata */}
                    {isExpanded && (
                      <div
                        className="px-5 py-4 border-t"
                        style={{
                          borderColor: 'var(--color-border)',
                          background: 'var(--color-surface-2)',
                        }}
                      >
                        <div className="grid grid-cols-2 gap-4 mb-3 text-xs">
                          <div>
                            <p
                              className="font-semibold mb-1"
                              style={{ color: 'var(--color-text-muted)' }}
                            >
                              Entry ID
                            </p>
                            <p className="font-mono" style={{ color: 'var(--color-text)' }}>
                              {entry.id}
                            </p>
                          </div>
                          {entry.targetId && (
                            <div>
                              <p
                                className="font-semibold mb-1"
                                style={{ color: 'var(--color-text-muted)' }}
                              >
                                Target ID
                              </p>
                              <p className="font-mono" style={{ color: 'var(--color-text)' }}>
                                {entry.targetId}
                              </p>
                            </div>
                          )}
                          {entry.tenantId && (
                            <div>
                              <p
                                className="font-semibold mb-1"
                                style={{ color: 'var(--color-text-muted)' }}
                              >
                                Tenant ID
                              </p>
                              <p className="font-mono" style={{ color: 'var(--color-text)' }}>
                                {entry.tenantId}
                              </p>
                            </div>
                          )}
                        </div>

                        {entry.metadata && Object.keys(entry.metadata).length > 0 && (
                          <div>
                            <p
                              className="text-xs font-semibold mb-2"
                              style={{ color: 'var(--color-text-muted)' }}
                            >
                              Metadata
                            </p>
                            <pre
                              className="text-xs overflow-x-auto rounded-lg p-3"
                              style={{
                                background: 'var(--color-surface)',
                                border: '1px solid var(--color-border)',
                                color: 'var(--color-text)',
                                fontFamily: 'var(--font-mono)',
                              }}
                            >
                              {JSON.stringify(entry.metadata, null, 2)}
                            </pre>
                          </div>
                        )}

                        {(!entry.metadata || Object.keys(entry.metadata).length === 0) && (
                          <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                            No additional metadata for this entry.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div
              className="flex items-center justify-between px-4 py-3 border-t"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                Page {page} of {totalPages} · {data?.total ?? 0} total entries
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-40"
                  style={{
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-surface)',
                    color: 'var(--color-text)',
                  }}
                >
                  Previous
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-40"
                  style={{
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-surface)',
                    color: 'var(--color-text)',
                  }}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
