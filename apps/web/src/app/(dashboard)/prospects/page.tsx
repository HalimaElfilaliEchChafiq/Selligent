'use client';

import { useState, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Upload, Download, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebounce } from '@/hooks/use-debounce';
import { useProspects, useDeleteProspect } from './hooks/use-prospects';
import { ProspectsTable } from './components/prospects-table';
import { CreateProspectDialog } from './components/create-prospect-dialog';
import { ImportDialog } from './components/import-dialog';
import { AssignDialog } from './components/assign-dialog';
import { exportCsv } from './api';
import { ProspectStatus, ProspectSource, type Prospect, type ListProspectsParams } from './types';
import { cn } from '@/lib/utils';

// ─── Status filter chip config ────────────────────────────────────────────────

const STATUS_CHIPS: Array<{ value: ProspectStatus; label: string }> = [
  { value: ProspectStatus.NEW, label: 'New' },
  { value: ProspectStatus.CONTACTED, label: 'Contacted' },
  { value: ProspectStatus.QUALIFIED, label: 'Qualified' },
  { value: ProspectStatus.CONVERTED, label: 'Converted' },
  { value: ProspectStatus.LOST, label: 'Lost' },
];

// ─── Wrapper with Suspense ────────────────────────────────────────────────────

export default function ProspectsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-10 w-full max-w-md" />
          <Skeleton className="h-[400px] w-full" />
        </div>
      }
    >
      <ProspectsPageContent />
    </Suspense>
  );
}

// ─── Page Content ─────────────────────────────────────────────────────────────

function ProspectsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // ── Read URL params ──
  const urlPage = Number(searchParams.get('page')) || 1;
  const urlSearch = searchParams.get('search') ?? '';
  const urlStatus = (searchParams.get('status') as ProspectStatus) || undefined;
  const urlSource = (searchParams.get('source') as ProspectSource) || undefined;

  // ── Local state (synced to URL) ──
  const [searchInput, setSearchInput] = useState(urlSearch);
  const debouncedSearch = useDebounce(searchInput, 300);
  const [page, setPage] = useState(urlPage);
  const [status, setStatus] = useState<ProspectStatus | undefined>(urlStatus);
  const [source, setSource] = useState<ProspectSource | undefined>(urlSource);

  // ── Dialog state ──
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<Prospect | null>(null);

  // ── URL sync ──
  const updateUrl = useCallback(
    (params: Record<string, string | undefined>) => {
      const newParams = new URLSearchParams(searchParams.toString());
      Object.entries(params).forEach(([key, value]) => {
        if (value) {
          newParams.set(key, value);
        } else {
          newParams.delete(key);
        }
      });
      router.replace(`/prospects?${newParams.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  // ── Query params ──
  const queryParams: ListProspectsParams = {
    page,
    pageSize: 20,
    search: debouncedSearch || undefined,
    status,
    source,
    sortBy: 'createdAt',
    sortOrder: 'DESC',
  };

  const { data, isLoading } = useProspects(queryParams);
  const deleteMutation = useDeleteProspect();

  // ── Handlers ──
  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    updateUrl({ page: newPage > 1 ? String(newPage) : undefined });
  };

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    setPage(1);
    updateUrl({ search: value || undefined, page: undefined });
  };

  const handleStatusFilter = (s: ProspectStatus) => {
    const newStatus = status === s ? undefined : s;
    setStatus(newStatus);
    setPage(1);
    updateUrl({ status: newStatus, page: undefined });
  };

  const handleSourceFilter = (s: string) => {
    const newSource = s ? (s as ProspectSource) : undefined;
    setSource(newSource);
    setPage(1);
    updateUrl({ source: newSource, page: undefined });
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this prospect?')) {
      await deleteMutation.mutateAsync(id);
    }
  };

  const handleExport = async () => {
    await exportCsv(queryParams);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Prospects</h1>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">
            Manage leads and contacts in your pipeline.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setImportDialogOpen(true)}>
            <Upload className="w-4 h-4" />
            Import
          </Button>
          <Button variant="outline" onClick={handleExport}>
            <Download className="w-4 h-4" />
            Export
          </Button>
          <Button onClick={() => setCreateDialogOpen(true)}>
            <Plus className="w-4 h-4" />
            Add Prospect
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        {/* Search + Source filter */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex-1 min-w-[240px] max-w-md">
            <Input
              placeholder="Search by name, email, or company…"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
          <div className="w-48">
            <Select value={source ?? ''} onChange={(e) => handleSourceFilter(e.target.value)}>
              <option value="">All Sources</option>
              {Object.values(ProspectSource).map((s) => (
                <option key={s} value={s}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {/* Status chips */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-medium text-[var(--color-text-muted)] mr-1">Status:</span>
          {STATUS_CHIPS.map(({ value, label }) => (
            <button
              key={value}
              onClick={() => handleStatusFilter(value)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium',
                'border transition-all duration-200 cursor-pointer',
                status === value
                  ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                  : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[var(--color-text-muted)]',
              )}
            >
              {label}
            </button>
          ))}
          {status && (
            <button
              onClick={() => {
                setStatus(undefined);
                updateUrl({ status: undefined, page: undefined });
              }}
              className="text-xs text-[var(--color-primary)] hover:underline ml-1"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <ProspectsTable
        data={data?.data ?? []}
        meta={data?.meta}
        isLoading={isLoading}
        page={page}
        onPageChange={handlePageChange}
        onDelete={handleDelete}
        onAssign={(p) => setAssignTarget(p)}
      />

      {/* Dialogs */}
      <CreateProspectDialog open={createDialogOpen} onClose={() => setCreateDialogOpen(false)} />
      <ImportDialog open={importDialogOpen} onClose={() => setImportDialogOpen(false)} />
      <AssignDialog
        open={!!assignTarget}
        onClose={() => setAssignTarget(null)}
        prospectId={assignTarget?.id ?? null}
        prospectName={assignTarget?.name ?? ''}
      />
    </div>
  );
}
