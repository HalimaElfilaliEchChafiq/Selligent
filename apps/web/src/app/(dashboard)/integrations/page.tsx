'use client';

import { useState, useSyncExternalStore } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Puzzle,
  Link2,
  Unlink,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  CalendarDays,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';

// ─── Types ──────────────────────────────────────────────────────────────────

interface CrmConnection {
  id: string;
  provider: 'hubspot' | 'salesforce';
  status: 'active' | 'error' | 'expired' | 'disconnected';
  lastSyncAt?: string;
  syncErrors?: number;
  createdAt: string;
  [key: string]: unknown;
}

interface CalendarConnection {
  id: string;
  provider: 'google' | 'outlook';
  email?: string;
  status: string;
  createdAt: string;
}

interface SyncLog {
  id: string;
  entityType: string;
  direction: string;
  status: string;
  recordsProcessed: number;
  recordsFailed: number;
  startedAt: string;
  completedAt?: string;
}

// ─── API ────────────────────────────────────────────────────────────────────

async function fetchCrmConnections(): Promise<CrmConnection[]> {
  const { data } = await apiClient.get<CrmConnection[]>('/crm-sync/connections');
  return data;
}

async function fetchCalendarConnections(): Promise<CalendarConnection[]> {
  const { data } = await apiClient.get<CalendarConnection[]>('/calendar/connections');
  return data;
}

async function disconnectCrm(id: string): Promise<void> {
  await apiClient.delete(`/crm-sync/connections/${id}`);
}

async function disconnectCalendar(provider: string): Promise<void> {
  await apiClient.delete(`/calendar/connections/${provider}`);
}

async function triggerSync(connectionId: string): Promise<void> {
  await apiClient.post(`/crm-sync/connections/${connectionId}/sync`);
}

async function fetchSyncLogs(connectionId: string): Promise<SyncLog[]> {
  const { data } = await apiClient.get<SyncLog[]>(`/crm-sync/connections/${connectionId}/logs`, {
    params: { limit: '10' },
  });
  return data;
}

// ─── Integration Cards Config ───────────────────────────────────────────────

interface IntegrationConfig {
  id: string;
  name: string;
  description: string;
  category: 'crm' | 'calendar' | 'email' | 'communication';
  logo: string;
  /** API route returning the OAuth consent URL (called with the JWT). */
  connectUrl?: string;
}

const INTEGRATIONS: IntegrationConfig[] = [
  {
    id: 'hubspot',
    name: 'HubSpot',
    description: 'Sync contacts, companies, and deals bidirectionally.',
    category: 'crm',
    logo: '🟠',
    connectUrl: '/crm-sync/connect/hubspot/url',
  },
  {
    id: 'salesforce',
    name: 'Salesforce',
    description: 'Sync leads, contacts, and opportunities with Salesforce.',
    category: 'crm',
    logo: '☁️',
    connectUrl: '/crm-sync/connect/salesforce/url',
  },
  {
    id: 'google',
    name: 'Google Calendar',
    description: 'Sync appointments and check availability in real-time.',
    category: 'calendar',
    logo: '📅',
    connectUrl: '/calendar/connect/google/url',
  },
  {
    id: 'outlook',
    name: 'Outlook Calendar',
    description: 'Sync appointments with Microsoft Outlook / Office 365.',
    category: 'calendar',
    logo: '📧',
    connectUrl: '/calendar/connect/outlook/url',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp Business',
    description: 'Send and receive messages via WhatsApp Business API.',
    category: 'communication',
    logo: '💬',
  },
  {
    id: 'smtp',
    name: 'Email (SMTP)',
    description: 'Send AI-powered email sequences and campaigns.',
    category: 'email',
    logo: '✉️',
  },
];

const CATEGORIES = ['all', 'crm', 'calendar', 'email', 'communication'];

// ─── Component ──────────────────────────────────────────────────────────────

/** API roles that hold the crm:manage permission. */
const CRM_MANAGER_ROLES = ['company_admin', 'saas_admin'];

interface OauthNotice {
  ok: boolean;
  text: string;
}

const subscribeToNothing = () => () => {};

/** Reads the OAuth result the API appends to the URL when it redirects back. */
function noticeFromSearch(search: string): OauthNotice | null {
  const params = new URLSearchParams(search);
  const connected = params.get('connected');
  if (connected) return { ok: true, text: `${connected} connected successfully.` };
  const failed = params.get('error');
  if (!failed) return null;
  return {
    ok: false,
    text: `${failed} connection failed: ${params.get('reason') ?? 'unknown error'}`,
  };
}

export default function IntegrationsPage() {
  const queryClient = useQueryClient();
  const role: string | undefined = useAuthStore((state) => state.user?.role);
  const canManageCrm = !!role && CRM_MANAGER_ROLES.includes(role);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [expandedConnection, setExpandedConnection] = useState<string | null>(null);

  const { data: crmConnections = [], isLoading: crmLoading } = useQuery({
    queryKey: ['crm-connections'],
    queryFn: fetchCrmConnections,
  });

  const { data: calendarConnections = [], isLoading: calLoading } = useQuery({
    queryKey: ['calendar-connections'],
    queryFn: fetchCalendarConnections,
  });

  const { data: syncLogs = [], isLoading: logsLoading } = useQuery({
    queryKey: ['sync-logs', expandedConnection],
    queryFn: () => fetchSyncLogs(expandedConnection!),
    enabled: !!expandedConnection,
  });

  const disconnectCrmMutation = useMutation({
    mutationFn: disconnectCrm,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['crm-connections'] }),
  });

  const disconnectCalMutation = useMutation({
    mutationFn: disconnectCalendar,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['calendar-connections'] }),
  });

  const syncMutation = useMutation({
    mutationFn: triggerSync,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm-connections'] });
      queryClient.invalidateQueries({ queryKey: ['sync-logs'] });
    },
  });

  // Build connected set
  const connectedCrm = new Map(crmConnections.map((c) => [c.provider, c]));
  const connectedCal = new Map(calendarConnections.map((c) => [c.provider, c]));

  function isConnected(integration: IntegrationConfig): boolean {
    if (integration.category === 'crm')
      return connectedCrm.has(integration.id as CrmConnection['provider']);
    if (integration.category === 'calendar')
      return connectedCal.has(integration.id as CalendarConnection['provider']);
    return false;
  }

  function getConnection(
    integration: IntegrationConfig,
  ): CrmConnection | CalendarConnection | undefined {
    if (integration.category === 'crm')
      return connectedCrm.get(integration.id as CrmConnection['provider']);
    if (integration.category === 'calendar')
      return connectedCal.get(integration.id as CalendarConnection['provider']);
    return undefined;
  }

  const filtered =
    categoryFilter === 'all'
      ? INTEGRATIONS
      : INTEGRATIONS.filter((i) => i.category === categoryFilter);

  const isLoading = crmLoading || calLoading;

  // Result of the OAuth round trip (?connected=hubspot or ?error=hubspot&reason=…)
  const search = useSyncExternalStore(
    subscribeToNothing,
    () => window.location.search,
    () => '',
  );
  const [startError, setStartError] = useState<OauthNotice | null>(null);
  const oauthNotice = startError ?? noticeFromSearch(search);

  async function startOAuth(integration: IntegrationConfig) {
    try {
      const { data } = await apiClient.get<{ url: string }>(integration.connectUrl!);
      if (!data?.url) throw new Error('No authorisation URL returned');
      window.location.assign(data.url);
    } catch (err) {
      const message =
        (err as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error
          ?.message ?? (err as Error).message;
      setStartError({ ok: false, text: `${integration.name}: ${message}` });
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center"
          style={{ background: 'hsl(var(--primary)/0.12)' }}
        >
          <Puzzle className="w-5 h-5" style={{ color: 'var(--color-primary)' }} />
        </div>
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text)]">Integrations</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Connect CRMs, calendars, email providers, and communication channels.
          </p>
        </div>
      </div>

      {oauthNotice && (
        <div
          role="status"
          className={cn(
            'rounded-xl border px-4 py-3 text-sm',
            oauthNotice.ok
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : 'border-rose-300 bg-rose-50 text-rose-800',
          )}
        >
          {oauthNotice.text}
        </div>
      )}

      {/* Category filters */}
      <div className="flex gap-2 flex-wrap">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategoryFilter(cat)}
            className={cn(
              'px-3 py-1.5 text-xs rounded-full font-medium transition-all capitalize',
              categoryFilter === cat
                ? 'bg-[var(--color-primary)] text-white'
                : 'bg-[var(--color-surface-2)] text-[var(--color-text-muted)] hover:bg-[var(--color-border)]',
            )}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Integration grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((integration) => {
            const connected = isConnected(integration);
            const connection = getConnection(integration);
            const crmConn = connection as CrmConnection | undefined;
            const canManage = integration.category !== 'crm' || canManageCrm;

            return (
              <div
                key={integration.id}
                className={cn(
                  'rounded-2xl border p-5 transition-all duration-200',
                  connected
                    ? 'border-emerald-500/30 bg-[hsl(var(--primary)/0.02)]'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)]',
                  'hover:shadow-md',
                )}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{integration.logo}</span>
                    <div>
                      <p className="text-sm font-semibold text-[var(--color-text)]">
                        {integration.name}
                      </p>
                      <Badge variant="secondary" className="text-[9px] capitalize mt-0.5">
                        {integration.category}
                      </Badge>
                    </div>
                  </div>
                  {connected && (
                    <div className="flex items-center gap-1 text-emerald-500">
                      <CheckCircle2 className="w-4 h-4" />
                      <span className="text-xs font-medium">Connected</span>
                    </div>
                  )}
                </div>

                <p className="text-xs text-[var(--color-text-muted)] mb-4 leading-relaxed">
                  {integration.description}
                </p>

                {connected && crmConn?.lastSyncAt && (
                  <p className="text-[10px] text-[var(--color-text-muted)] mb-3">
                    <Clock className="w-3 h-3 inline mr-0.5" />
                    Last sync: {new Date(crmConn.lastSyncAt).toLocaleString()}
                  </p>
                )}

                <div className="flex items-center gap-2">
                  {connected ? (
                    <>
                      {integration.category === 'crm' && crmConn && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => syncMutation.mutate(crmConn.id)}
                            disabled={syncMutation.isPending}
                            className="text-xs"
                          >
                            <RefreshCw
                              className={cn(
                                'w-3 h-3 mr-1',
                                syncMutation.isPending && 'animate-spin',
                              )}
                            />
                            Sync Now
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setExpandedConnection(
                                expandedConnection === crmConn.id ? null : crmConn.id,
                              )
                            }
                            className="text-xs"
                          >
                            Logs
                          </Button>
                        </>
                      )}
                      {canManage && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (!confirm(`Disconnect ${integration.name}?`)) return;
                            if (integration.category === 'crm' && crmConn) {
                              disconnectCrmMutation.mutate(crmConn.id);
                            } else if (integration.category === 'calendar') {
                              disconnectCalMutation.mutate(integration.id);
                            }
                          }}
                          className="text-xs text-[var(--color-error)] ml-auto"
                        >
                          <Unlink className="w-3 h-3 mr-1" />
                          Disconnect
                        </Button>
                      )}
                    </>
                  ) : !canManage ? (
                    <Badge variant="secondary" className="text-[10px]">
                      Ask an admin to connect
                    </Badge>
                  ) : integration.connectUrl ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void startOAuth(integration)}
                      className="text-xs"
                    >
                      <Link2 className="w-3 h-3 mr-1" />
                      Connect
                    </Button>
                  ) : (
                    <Badge variant="secondary" className="text-[10px]">
                      Configure in Settings
                    </Badge>
                  )}
                </div>

                {/* Sync logs */}
                {expandedConnection === crmConn?.id && (
                  <div className="mt-4 pt-3 border-t border-[var(--color-border)] space-y-2">
                    <p className="text-xs font-medium text-[var(--color-text)]">Recent Sync Logs</p>
                    {logsLoading ? (
                      <Skeleton className="h-20 rounded-lg" />
                    ) : syncLogs.length === 0 ? (
                      <p className="text-xs text-[var(--color-text-muted)]">No sync history yet.</p>
                    ) : (
                      syncLogs.slice(0, 5).map((log) => (
                        <div
                          key={log.id}
                          className="flex items-center justify-between text-[10px] py-1.5 border-b border-[var(--color-border)] last:border-0"
                        >
                          <div className="flex items-center gap-1.5">
                            {log.status === 'completed' ? (
                              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                            ) : log.status === 'failed' ? (
                              <XCircle className="w-3 h-3 text-red-500" />
                            ) : (
                              <Loader2 className="w-3 h-3 text-blue-500 animate-spin" />
                            )}
                            <span className="text-[var(--color-text)] capitalize">
                              {log.entityType}
                            </span>
                            <span className="text-[var(--color-text-muted)]">
                              · {log.direction}
                            </span>
                          </div>
                          <div className="text-[var(--color-text-muted)]">
                            {log.recordsProcessed} synced ·{' '}
                            {new Date(log.startedAt).toLocaleDateString()}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
