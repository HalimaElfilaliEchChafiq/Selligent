'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  UserCheck,
  PauseCircle,
  PlayCircle,
  Globe,
  Clock,
  Users,
  CreditCard,
  ScrollText,
  Settings,
  Mail,
  Shield,
  ExternalLink,
  RefreshCw,
  Key,
} from 'lucide-react';
import { format } from 'date-fns';
import { adminTenantsApi, type AdminUser, type AuditLogEntry } from '@/lib/admin-api';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { AdminTable, type Column } from '@/components/admin/AdminTable';
import { ImpersonationDialog } from '@/components/admin/ImpersonationDialog';

type Tab = 'overview' | 'users' | 'billing' | 'audit';

const TABS: { key: Tab; label: string; icon: React.ElementType }[] = [
  { key: 'overview', label: 'Overview', icon: Settings },
  { key: 'users', label: 'Users', icon: Users },
  { key: 'billing', label: 'Usage & Billing', icon: CreditCard },
  { key: 'audit', label: 'Audit Log', icon: ScrollText },
];

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      className="rounded-xl border p-5"
      style={{
        background: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <p className="text-sm font-semibold mb-4" style={{ color: 'var(--color-text)' }}>
        {title}
      </p>
      {children}
    </div>
  );
}

function FieldRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div
      className="flex items-center justify-between py-2.5"
      style={{ borderBottom: '1px solid var(--color-border)' }}
    >
      <span className="text-xs font-medium" style={{ color: 'var(--color-text-muted)' }}>
        {label}
      </span>
      <span className="text-sm text-right" style={{ color: 'var(--color-text)', maxWidth: '60%' }}>
        {value || '—'}
      </span>
    </div>
  );
}

export default function TenantDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [showImpersonate, setShowImpersonate] = useState(false);
  const [impersonateUserId, setImpersonateUserId] = useState<string | undefined>(undefined);
  const [impersonateUserName, setImpersonateUserName] = useState<string | undefined>(undefined);
  const [auditPage, setAuditPage] = useState(1);
  const [showSuspendForm, setShowSuspendForm] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [resetToken, setResetToken] = useState<string | null>(null);

  // ── Queries ────────────────────────────────────────────────────────────────
  const { data: tenant, isLoading: tenantLoading } = useQuery({
    queryKey: ['admin-tenant', id],
    queryFn: () => adminTenantsApi.getOne(id),
    enabled: !!id,
  });

  const { data: settings, isLoading: settingsLoading } = useQuery({
    queryKey: ['admin-tenant-settings', id],
    queryFn: () => adminTenantsApi.getSettings(id),
    enabled: !!id && activeTab === 'billing',
  });

  const { data: users, isLoading: usersLoading } = useQuery({
    queryKey: ['admin-tenant-users', id],
    queryFn: () => adminTenantsApi.getUsers(id),
    enabled: !!id && activeTab === 'users',
  });

  const { data: auditLog, isLoading: auditLoading } = useQuery({
    queryKey: ['admin-tenant-audit', id, auditPage],
    queryFn: () => adminTenantsApi.getAuditLog(id, { page: auditPage, pageSize: 20 }),
    enabled: !!id && activeTab === 'audit',
  });

  // ── Mutations ──────────────────────────────────────────────────────────────
  const suspendMutation = useMutation({
    mutationFn: () => adminTenantsApi.suspend(id, suspendReason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-tenant', id] });
      void qc.invalidateQueries({ queryKey: ['admin-tenants'] });
      setShowSuspendForm(false);
      setSuspendReason('');
    },
  });

  const reactivateMutation = useMutation({
    mutationFn: () => adminTenantsApi.reactivate(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-tenant', id] });
      void qc.invalidateQueries({ queryKey: ['admin-tenants'] });
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: (userId: string) => adminTenantsApi.resetUserPassword(id, userId),
    onSuccess: (data) => setResetToken(data.resetToken),
  });

  // ── User table columns ────────────────────────────────────────────────────
  const userColumns: Column<AdminUser>[] = [
    {
      key: 'email',
      header: 'User',
      render: (_, u) => (
        <div>
          <p className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>
            {u.firstName || u.lastName
              ? `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim()
              : u.email}
          </p>
          {(u.firstName || u.lastName) && (
            <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
              {u.email}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      width: '120px',
      render: (_, u) => (
        <span
          className="text-xs font-semibold px-2 py-1 rounded-full capitalize"
          style={{ background: 'hsl(258 90% 66% / 0.1)', color: 'hsl(258 90% 56%)' }}
        >
          {u.role}
        </span>
      ),
    },
    {
      key: 'isActive',
      header: 'Status',
      width: '90px',
      render: (_, u) => <StatusBadge status={u.isActive ? 'active' : 'suspended'} />,
    },
    {
      key: 'lastLoginAt',
      header: 'Last Login',
      width: '130px',
      render: (_, u) => (
        <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          {u.lastLoginAt ? format(new Date(u.lastLoginAt), 'MMM d, yyyy') : 'Never'}
        </span>
      ),
    },
    {
      key: 'id',
      header: 'Actions',
      width: '160px',
      render: (_, u) => (
        <div className="flex items-center gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setImpersonateUserId(u.id);
              setImpersonateUserName(u.email);
              setShowImpersonate(true);
            }}
            className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors"
            style={{ background: 'hsl(38 92% 50% / 0.1)', color: 'hsl(38 92% 45%)' }}
            title="Impersonate this user"
          >
            <UserCheck className="w-3.5 h-3.5" />
            Login as
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              resetPasswordMutation.mutate(u.id);
            }}
            className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors"
            style={{ background: 'hsl(220 90% 60% / 0.1)', color: 'hsl(220 90% 50%)' }}
            title="Generate password reset link"
          >
            <Key className="w-3.5 h-3.5" />
            Reset pw
          </button>
        </div>
      ),
    },
  ];

  // ── Audit log columns ─────────────────────────────────────────────────────
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);

  const auditColumns: Column<AuditLogEntry>[] = [
    {
      key: 'createdAt',
      header: 'Time',
      width: '150px',
      render: (_, e) => (
        <span className="text-xs font-mono" style={{ color: 'var(--color-text-muted)' }}>
          {format(new Date(e.createdAt), 'MMM d HH:mm:ss')}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (_, e) => {
        const isError = e.action.includes('failed') || e.action.includes('error');
        return (
          <span
            className="text-xs font-mono font-semibold"
            style={{ color: isError ? 'hsl(0 84% 55%)' : 'var(--color-text)' }}
          >
            {e.action}
          </span>
        );
      },
    },
    {
      key: 'actorId',
      header: 'Actor',
      width: '200px',
      render: (_, e) => (
        <span className="text-xs font-mono" style={{ color: 'var(--color-text-muted)' }}>
          {e.actorId ? e.actorId.slice(0, 8) + '…' : 'system'}
        </span>
      ),
    },
    {
      key: 'ipAddress',
      header: 'IP',
      width: '130px',
      render: (_, e) => (
        <span className="text-xs font-mono" style={{ color: 'var(--color-text-muted)' }}>
          {e.ipAddress ?? '—'}
        </span>
      ),
    },
    {
      key: 'id',
      header: '',
      width: '60px',
      render: (_, e) => (
        <button
          onClick={(ev) => {
            ev.stopPropagation();
            setExpandedAuditId(expandedAuditId === e.id ? null : e.id);
          }}
          className="text-xs px-2 py-1 rounded"
          style={{ color: 'var(--color-primary)', background: 'hsl(258 90% 66% / 0.08)' }}
        >
          {expandedAuditId === e.id ? 'Less' : 'More'}
        </button>
      ),
    },
  ];

  if (tenantLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-10 rounded-xl w-1/3" style={{ background: 'var(--color-surface-2)' }} />
        <div className="h-32 rounded-xl" style={{ background: 'var(--color-surface-2)' }} />
      </div>
    );
  }

  if (!tenant) {
    return (
      <div className="text-center py-16" style={{ color: 'var(--color-text-muted)' }}>
        Tenant not found.
      </div>
    );
  }

  return (
    <>
      <div className="space-y-6">
        {/* ─── Back + Header ─── */}
        <div>
          <button
            onClick={() => router.back()}
            className="flex items-center gap-1.5 text-sm mb-4 transition-colors"
            style={{ color: 'var(--color-text-muted)' }}
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Tenants
          </button>

          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              {/* Avatar */}
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center text-2xl font-bold text-white flex-shrink-0"
                style={{
                  background: 'linear-gradient(135deg, hsl(258 90% 66%), hsl(280 90% 66%))',
                  boxShadow: '0 0 20px hsl(258 90% 66% / 0.3)',
                }}
              >
                {tenant.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
                    {tenant.name}
                  </h1>
                  <StatusBadge status={tenant.status} />
                </div>
                <p className="text-sm mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                  {tenant.slug}
                  {tenant.domain && (
                    <a
                      href={`https://${tenant.domain}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 inline-flex items-center gap-1 hover:underline"
                      style={{ color: 'var(--color-primary)' }}
                    >
                      {tenant.domain}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                onClick={() => {
                  setImpersonateUserId(undefined);
                  setImpersonateUserName(undefined);
                  setShowImpersonate(true);
                }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all"
                style={{
                  background: 'hsl(38 92% 50% / 0.1)',
                  color: 'hsl(38 92% 45%)',
                  border: '1px solid hsl(38 92% 50% / 0.3)',
                }}
              >
                <UserCheck className="w-4 h-4" />
                Impersonate
              </button>

              {tenant.status === 'active' ? (
                <button
                  onClick={() => setShowSuspendForm(true)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all"
                  style={{ background: 'hsl(38 92% 50%)', color: 'white' }}
                >
                  <PauseCircle className="w-4 h-4" />
                  Suspend
                </button>
              ) : tenant.status === 'suspended' ? (
                <button
                  onClick={() => reactivateMutation.mutate()}
                  disabled={reactivateMutation.isPending}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all"
                  style={{ background: 'hsl(142 71% 45%)', color: 'white' }}
                >
                  {reactivateMutation.isPending ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <PlayCircle className="w-4 h-4" />
                  )}
                  Reactivate
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* ─── Suspension warning ─── */}
        {tenant.status === 'suspended' && tenant.suspensionReason && (
          <div
            className="rounded-xl p-4 flex items-start gap-3"
            style={{
              background: 'hsl(38 92% 50% / 0.08)',
              border: '1px solid hsl(38 92% 50% / 0.25)',
            }}
          >
            <PauseCircle
              className="w-5 h-5 mt-0.5 flex-shrink-0"
              style={{ color: 'hsl(38 92% 50%)' }}
            />
            <div>
              <p className="text-sm font-semibold" style={{ color: 'hsl(38 60% 35%)' }}>
                Tenant is suspended
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'hsl(38 60% 40%)' }}>
                Reason: {tenant.suspensionReason}
                {tenant.suspendedAt &&
                  ` · Suspended on ${format(new Date(tenant.suspendedAt), 'MMM d, yyyy')}`}
              </p>
            </div>
          </div>
        )}

        {/* ─── Tabs ─── */}
        <div
          className="flex gap-1 p-1 rounded-xl"
          style={{ background: 'var(--color-surface-2)', border: '1px solid var(--color-border)' }}
        >
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all flex-1 justify-center"
              style={{
                background: activeTab === key ? 'var(--color-surface)' : 'transparent',
                color: activeTab === key ? 'var(--color-text)' : 'var(--color-text-muted)',
                boxShadow: activeTab === key ? 'var(--shadow-sm)' : 'none',
              }}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {/* ─── Tab: Overview ─── */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <SectionCard title="Basic Information">
              <FieldRow
                label="Tenant ID"
                value={<span className="font-mono text-xs">{tenant.id}</span>}
              />
              <FieldRow label="Name" value={tenant.name} />
              <FieldRow
                label="Slug"
                value={<span className="font-mono text-xs">{tenant.slug}</span>}
              />
              <FieldRow
                label="Domain"
                value={
                  tenant.domain ? (
                    <a
                      href={`https://${tenant.domain}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1"
                      style={{ color: 'var(--color-primary)' }}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      {tenant.domain}
                    </a>
                  ) : null
                }
              />
              <FieldRow label="Status" value={<StatusBadge status={tenant.status} />} />
              <FieldRow
                label="Created"
                value={
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {format(new Date(tenant.createdAt), 'MMM d, yyyy HH:mm')}
                  </span>
                }
              />
            </SectionCard>

            <SectionCard title="Localization & Settings">
              <FieldRow label="Timezone" value={tenant.timezone} />
              <FieldRow label="Default Language" value={tenant.defaultLanguage} />
              <FieldRow label="Default Currency" value={tenant.defaultCurrency} />
            </SectionCard>

            {tenant.plan && (
              <SectionCard title="Current Plan">
                <FieldRow label="Plan Name" value={tenant.plan.name} />
                <FieldRow
                  label="Tier"
                  value={<span className="capitalize">{tenant.plan.tier}</span>}
                />
                <FieldRow label="Price" value={`$${tenant.plan.price} / ${tenant.plan.interval}`} />
                <FieldRow
                  label="Plan Status"
                  value={
                    tenant.plan.isDeprecated ? (
                      <StatusBadge status="suspended" />
                    ) : tenant.plan.isActive ? (
                      <StatusBadge status="active" />
                    ) : (
                      <StatusBadge status="deleted" />
                    )
                  }
                />
              </SectionCard>
            )}

            {tenant.subscription && (
              <SectionCard title="Subscription">
                <FieldRow
                  label="Sub Status"
                  value={<StatusBadge status={tenant.subscription.status} />}
                />
                <FieldRow label="Amount" value={`$${tenant.subscription.amount} / month`} />
                {tenant.subscription.currentPeriodEnd && (
                  <FieldRow
                    label="Current Period Ends"
                    value={format(new Date(tenant.subscription.currentPeriodEnd), 'MMM d, yyyy')}
                  />
                )}
                {tenant.subscription.stripeSubscriptionId && (
                  <FieldRow
                    label="Stripe ID"
                    value={
                      <a
                        href={`https://dashboard.stripe.com/subscriptions/${tenant.subscription.stripeSubscriptionId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-xs font-mono"
                        style={{ color: 'var(--color-primary)' }}
                      >
                        {tenant.subscription.stripeSubscriptionId.slice(0, 20)}…
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    }
                  />
                )}
              </SectionCard>
            )}
          </div>
        )}

        {/* ─── Tab: Users ─── */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                {users?.length ?? 0} users in this tenant
              </p>
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4" style={{ color: 'var(--color-text-muted)' }} />
                <span className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                  Click &quot;Login as&quot; to impersonate a specific user
                </span>
              </div>
            </div>

            {/* Reset token result */}
            {resetToken && (
              <div
                className="rounded-xl p-4"
                style={{
                  background: 'hsl(220 90% 60% / 0.08)',
                  border: '1px solid hsl(220 90% 60% / 0.25)',
                }}
              >
                <p className="text-sm font-semibold mb-2" style={{ color: 'hsl(220 90% 40%)' }}>
                  Password Reset Token (valid 24h)
                </p>
                <p className="text-xs font-mono break-all" style={{ color: 'hsl(220 90% 40%)' }}>
                  {resetToken}
                </p>
                <button
                  onClick={() => setResetToken(null)}
                  className="text-xs mt-2 underline"
                  style={{ color: 'hsl(220 90% 50%)' }}
                >
                  Dismiss
                </button>
              </div>
            )}

            <AdminTable<AdminUser>
              columns={userColumns}
              data={users ?? []}
              loading={usersLoading}
              emptyMessage="No users found in this tenant."
            />
          </div>
        )}

        {/* ─── Tab: Billing ─── */}
        {activeTab === 'billing' && (
          <div className="space-y-6">
            {settingsLoading ? (
              <div className="space-y-4 animate-pulse">
                {Array.from({ length: 2 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-40 rounded-xl"
                    style={{ background: 'var(--color-surface-2)' }}
                  />
                ))}
              </div>
            ) : settings ? (
              <>
                <SectionCard title="Plan & Subscription Details">
                  {settings.plan && (
                    <>
                      <FieldRow label="Plan" value={settings.plan.name} />
                      <FieldRow
                        label="Tier"
                        value={<span className="capitalize">{settings.plan.tier}</span>}
                      />
                      <FieldRow label="Monthly Price" value={`$${settings.plan.price}`} />
                    </>
                  )}
                  {settings.subscription && (
                    <>
                      <FieldRow
                        label="Subscription Status"
                        value={<StatusBadge status={settings.subscription.status} />}
                      />
                      <FieldRow label="MRR" value={`$${settings.subscription.amount}`} />
                      {settings.subscription.currentPeriodStart && (
                        <FieldRow
                          label="Period"
                          value={`${format(new Date(settings.subscription.currentPeriodStart), 'MMM d')} – ${settings.subscription.currentPeriodEnd ? format(new Date(settings.subscription.currentPeriodEnd), 'MMM d, yyyy') : '?'}`}
                        />
                      )}
                    </>
                  )}
                </SectionCard>

                {settings.plan?.limits && Object.keys(settings.plan.limits).length > 0 && (
                  <SectionCard title="Plan Limits">
                    {Object.entries(settings.plan.limits).map(([key, val]) => (
                      <FieldRow key={key} label={key.replace(/_/g, ' ')} value={String(val)} />
                    ))}
                  </SectionCard>
                )}

                {settings.plan?.features && Object.keys(settings.plan.features).length > 0 && (
                  <SectionCard title="Feature Flags">
                    <div className="grid grid-cols-2 gap-2">
                      {Object.entries(settings.plan.features).map(([key, enabled]) => (
                        <div key={key} className="flex items-center gap-2 py-1.5">
                          <span
                            className="w-2 h-2 rounded-full flex-shrink-0"
                            style={{
                              background: enabled ? 'hsl(142 71% 45%)' : 'hsl(220 10% 55%)',
                            }}
                          />
                          <span className="text-xs" style={{ color: 'var(--color-text)' }}>
                            {key.replace(/_/g, ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </SectionCard>
                )}
              </>
            ) : (
              <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                No billing data available.
              </p>
            )}
          </div>
        )}

        {/* ─── Tab: Audit Log ─── */}
        {activeTab === 'audit' && (
          <div className="space-y-4">
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
              Showing audit log entries for this tenant
            </p>

            <AdminTable<AuditLogEntry>
              columns={auditColumns}
              data={auditLog?.data ?? []}
              loading={auditLoading}
              emptyMessage="No audit log entries found."
              page={auditPage}
              pageSize={20}
              total={auditLog?.total ?? 0}
              onPageChange={setAuditPage}
              onRowClick={(row) => setExpandedAuditId(expandedAuditId === row.id ? null : row.id)}
            />

            {/* Expanded metadata */}
            {expandedAuditId && auditLog?.data.find((e) => e.id === expandedAuditId)?.metadata && (
              <div
                className="rounded-xl p-4"
                style={{
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                }}
              >
                <p
                  className="text-xs font-semibold mb-2"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  Full Metadata
                </p>
                <pre
                  className="text-xs overflow-x-auto"
                  style={{ color: 'var(--color-text)', fontFamily: 'var(--font-mono)' }}
                >
                  {JSON.stringify(
                    auditLog.data.find((e) => e.id === expandedAuditId)?.metadata,
                    null,
                    2,
                  )}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ─── Suspend form modal ─── */}
      {showSuspendForm && (
        <div
          className="fixed inset-0 z-[400] flex items-center justify-center p-4"
          style={{ background: 'hsl(0 0% 0% / 0.6)', backdropFilter: 'blur(4px)' }}
        >
          <div
            className="w-full max-w-sm rounded-2xl p-6 space-y-4"
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              boxShadow: 'var(--shadow-xl)',
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center"
                style={{ background: 'hsl(38 92% 50% / 0.1)', color: 'hsl(38 92% 50%)' }}
              >
                <PauseCircle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold" style={{ color: 'var(--color-text)' }}>
                  Suspend Tenant
                </p>
                <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                  Users will be blocked from logging in.
                </p>
              </div>
            </div>
            <div>
              <label
                className="text-xs font-medium block mb-1.5"
                style={{ color: 'var(--color-text)' }}
              >
                Reason <span style={{ color: 'hsl(0 84% 60%)' }}>*</span>
              </label>
              <input
                type="text"
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="e.g. Non-payment — overdue 30 days"
                className="w-full px-3 py-2.5 rounded-lg text-sm"
                style={{
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-surface-2)',
                  color: 'var(--color-text)',
                }}
              />
            </div>
            <div className="flex gap-3 pt-1">
              <button
                onClick={() => {
                  setShowSuspendForm(false);
                  setSuspendReason('');
                }}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
                style={{
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-surface)',
                  color: 'var(--color-text)',
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => suspendMutation.mutate()}
                disabled={!suspendReason.trim() || suspendMutation.isPending}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
                style={{ background: 'hsl(38 92% 50%)' }}
              >
                {suspendMutation.isPending ? 'Suspending…' : 'Suspend'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Impersonation dialog ─── */}
      {showImpersonate && (
        <ImpersonationDialog
          tenantId={!impersonateUserId ? id : undefined}
          targetUserId={impersonateUserId}
          targetUserName={impersonateUserName}
          onClose={() => {
            setShowImpersonate(false);
            setImpersonateUserId(undefined);
            setImpersonateUserName(undefined);
          }}
        />
      )}
    </>
  );
}
