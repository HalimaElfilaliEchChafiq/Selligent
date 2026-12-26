'use client';

import { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  Search,
  Plus,
  MoreVertical,
  Eye,
  PauseCircle,
  PlayCircle,
  UserCheck,
  X,
  Filter,
} from 'lucide-react';
import { format } from 'date-fns';
import {
  adminTenantsApi,
  adminPlansApi,
  type AdminTenant,
  type TenantFilterParams,
} from '@/lib/admin-api';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { AdminTable, type Column } from '@/components/admin/AdminTable';
import { ImpersonationDialog } from '@/components/admin/ImpersonationDialog';

export default function TenantsPage() {
  const router = useRouter();
  const qc = useQueryClient();

  // ── Filters ───────────────────────────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [planFilter, setPlanFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState<'ASC' | 'DESC'>('DESC');

  // ── Dialogs ───────────────────────────────────────────────────────────────
  const [impersonateTenantId, setImpersonateTenantId] = useState<string | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<AdminTenant | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  // ── Data ──────────────────────────────────────────────────────────────────
  const params: TenantFilterParams = {
    search: debouncedSearch || undefined,
    status: (statusFilter as 'active' | 'suspended' | 'deleted') || undefined,
    planId: planFilter || undefined,
    page,
    pageSize: 20,
    sortBy,
    sortDir,
  };

  const { data, isLoading } = useQuery({
    queryKey: ['admin-tenants', params],
    queryFn: () => adminTenantsApi.list(params),
    staleTime: 30_000,
  });

  const { data: plans } = useQuery({
    queryKey: ['admin-plans'],
    queryFn: adminPlansApi.list,
    staleTime: 300_000,
  });

  const suspendMutation = useMutation({
    mutationFn: (t: AdminTenant) => adminTenantsApi.suspend(t.id, suspendReason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-tenants'] });
      setSuspendTarget(null);
      setSuspendReason('');
    },
  });

  const reactivateMutation = useMutation({
    mutationFn: (id: string) => adminTenantsApi.reactivate(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-tenants'] }),
  });

  // Debounce search
  const handleSearchChange = useCallback((val: string) => {
    setSearch(val);
    clearTimeout((window as unknown as { _st?: number })._st);
    (window as unknown as { _st?: number })._st = window.setTimeout(() => {
      setDebouncedSearch(val);
      setPage(1);
    }, 300);
  }, []);

  // ── Table columns ─────────────────────────────────────────────────────────
  const columns: Column<AdminTenant>[] = [
    {
      key: 'name',
      header: 'Tenant',
      sortable: true,
      render: (_, row) => (
        <div>
          <p className="font-medium" style={{ color: 'var(--color-text)' }}>
            {row.name}
          </p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
            {row.slug}
            {row.domain ? ` · ${row.domain}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      width: '120px',
      render: (_, row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'plan',
      header: 'Plan',
      width: '130px',
      render: (_, row) =>
        row.plan ? (
          <span
            className="text-xs font-semibold px-2 py-1 rounded-full capitalize"
            style={{
              background: 'hsl(258 90% 66% / 0.1)',
              color: 'hsl(258 90% 56%)',
            }}
          >
            {row.plan.name}
          </span>
        ) : (
          <span style={{ color: 'var(--color-text-muted)' }}>—</span>
        ),
    },
    {
      key: 'userCount',
      header: 'Users',
      sortable: true,
      width: '80px',
      render: (_, row) => (
        <span style={{ color: 'var(--color-text)' }}>{row.userCount ?? '—'}</span>
      ),
    },
    {
      key: 'subscription',
      header: 'MRR',
      width: '100px',
      render: (_, row) =>
        row.subscription ? (
          <span className="font-semibold" style={{ color: 'var(--color-text)' }}>
            ${row.subscription.amount.toLocaleString()}
          </span>
        ) : (
          <span style={{ color: 'var(--color-text-muted)' }}>—</span>
        ),
    },
    {
      key: 'createdAt',
      header: 'Created',
      sortable: true,
      width: '120px',
      render: (_, row) => (
        <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          {format(new Date(row.createdAt), 'MMM d, yyyy')}
        </span>
      ),
    },
    {
      key: 'id',
      header: '',
      width: '48px',
      render: (_, row) => (
        <div className="relative">
          <button
            id={`menu-btn-${row.id}`}
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpenId(menuOpenId === row.id ? null : row.id);
            }}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
            style={{ color: 'var(--color-text-muted)' }}
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {menuOpenId === row.id && (
            <div
              className="absolute right-0 z-50 w-48 rounded-xl shadow-lg py-1"
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                boxShadow: 'var(--shadow-lg)',
                top: '100%',
                marginTop: 4,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => {
                  setMenuOpenId(null);
                  router.push(`/admin/tenants/${row.id}`);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors"
                style={{ color: 'var(--color-text)' }}
              >
                <Eye className="w-4 h-4" />
                View Detail
              </button>
              <button
                onClick={() => {
                  setMenuOpenId(null);
                  setImpersonateTenantId(row.id);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors"
                style={{ color: 'var(--color-text)' }}
              >
                <UserCheck className="w-4 h-4" />
                Impersonate User
              </button>
              <div style={{ height: 1, background: 'var(--color-border)', margin: '4px 0' }} />
              {row.status === 'active' ? (
                <button
                  onClick={() => {
                    setMenuOpenId(null);
                    setSuspendTarget(row);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors"
                  style={{ color: 'hsl(38 92% 45%)' }}
                >
                  <PauseCircle className="w-4 h-4" />
                  Suspend
                </button>
              ) : row.status === 'suspended' ? (
                <button
                  onClick={() => {
                    setMenuOpenId(null);
                    reactivateMutation.mutate(row.id);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors"
                  style={{ color: 'hsl(142 71% 40%)' }}
                >
                  <PlayCircle className="w-4 h-4" />
                  Reactivate
                </button>
              ) : null}
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      {/* Click-outside for menu */}
      {menuOpenId && <div className="fixed inset-0 z-40" onClick={() => setMenuOpenId(null)} />}

      <div className="space-y-6">
        {/* ─── Header ─── */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
              Tenants
            </h1>
            <p className="mt-0.5 text-sm" style={{ color: 'var(--color-text-muted)' }}>
              {data?.total ?? 0} total tenants
            </p>
          </div>
          <button
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all"
            style={{ background: 'var(--color-primary)' }}
          >
            <Plus className="w-4 h-4" />
            New Tenant
          </button>
        </div>

        {/* ─── Filters ─── */}
        <div
          className="rounded-xl border p-4 flex flex-wrap items-center gap-3"
          style={{
            background: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
          }}
        >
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
              placeholder="Search by name, slug, or domain…"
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

          {/* Status filter */}
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4" style={{ color: 'var(--color-text-muted)' }} />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="text-sm px-3 py-2 rounded-lg"
              style={{
                border: '1px solid var(--color-border)',
                background: 'var(--color-surface-2)',
                color: 'var(--color-text)',
              }}
            >
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="deleted">Deleted</option>
            </select>
          </div>

          {/* Plan filter */}
          <select
            value={planFilter}
            onChange={(e) => {
              setPlanFilter(e.target.value);
              setPage(1);
            }}
            className="text-sm px-3 py-2 rounded-lg"
            style={{
              border: '1px solid var(--color-border)',
              background: 'var(--color-surface-2)',
              color: 'var(--color-text)',
            }}
          >
            <option value="">All Plans</option>
            {plans?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {/* Active filters count */}
          {(statusFilter || planFilter || debouncedSearch) && (
            <button
              onClick={() => {
                setSearch('');
                setDebouncedSearch('');
                setStatusFilter('');
                setPlanFilter('');
                setPage(1);
              }}
              className="text-xs font-medium px-3 py-2 rounded-lg transition-colors"
              style={{
                color: 'hsl(0 84% 60%)',
                border: '1px solid hsl(0 84% 60% / 0.3)',
                background: 'hsl(0 84% 60% / 0.05)',
              }}
            >
              Clear filters
            </button>
          )}
        </div>

        {/* ─── Table ─── */}
        <AdminTable<AdminTenant>
          columns={columns}
          data={data?.data ?? []}
          loading={isLoading}
          emptyMessage="No tenants found. Try adjusting your filters."
          page={page}
          pageSize={20}
          total={data?.total ?? 0}
          onPageChange={setPage}
          sortBy={sortBy}
          sortDir={sortDir}
          onSort={(key, dir) => {
            setSortBy(key);
            setSortDir(dir);
            setPage(1);
          }}
          onRowClick={(row) => router.push(`/admin/tenants/${row.id}`)}
        />
      </div>

      {/* ─── Suspend dialog ─── */}
      {suspendTarget && (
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
            <div>
              <p className="text-base font-bold" style={{ color: 'var(--color-text)' }}>
                Suspend &quot;{suspendTarget.name}&quot;?
              </p>
              <p className="text-sm mt-1" style={{ color: 'var(--color-text-muted)' }}>
                All users in this tenant will be blocked from logging in.
              </p>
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
                  setSuspendTarget(null);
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
                onClick={() => suspendMutation.mutate(suspendTarget)}
                disabled={!suspendReason.trim() || suspendMutation.isPending}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
                style={{ background: 'hsl(38 92% 50%)' }}
              >
                {suspendMutation.isPending ? 'Suspending…' : 'Suspend Tenant'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Impersonation dialog ─── */}
      {impersonateTenantId && (
        <ImpersonationDialog
          tenantId={impersonateTenantId}
          onClose={() => setImpersonateTenantId(null)}
        />
      )}
    </>
  );
}
