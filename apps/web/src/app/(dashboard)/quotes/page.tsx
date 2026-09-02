'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  FileText,
  Plus,
  Send,
  CheckCircle2,
  XCircle,
  Download,
  Eye,
  Trash2,
  DollarSign,
  Pencil,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { DataTable, type ColumnDef } from '@/components/data/data-table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

// ─── Types ──────────────────────────────────────────────────────────────────

interface QuoteLineItem {
  id: string;
  productId: string;
  productName?: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
}

interface Quote {
  id: string;
  quoteNumber: string;
  title: string;
  status: 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'expired';
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  validUntil?: string;
  notes?: string;
  prospectId: string;
  prospect?: { id: string; firstName: string; lastName: string; email: string; company?: string };
  lineItems?: QuoteLineItem[];
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

interface PaginatedResult<T> {
  data: T[];
  meta: { total: number; page: number; pageSize: number; totalPages: number };
}

// ─── API ────────────────────────────────────────────────────────────────────

async function fetchQuotes(params: Record<string, string> = {}): Promise<PaginatedResult<Quote>> {
  const { data } = await apiClient.get<PaginatedResult<Quote>>('/quotes', {
    params: { pageSize: '50', ...params },
  });
  return data;
}

async function createQuote(dto: Record<string, unknown>): Promise<Quote> {
  const { data } = await apiClient.post<Quote>('/quotes', dto);
  return data;
}

async function deleteQuote(id: string): Promise<void> {
  await apiClient.delete(`/quotes/${id}`);
}

async function sendQuote(id: string): Promise<void> {
  await apiClient.post(`/quotes/${id}/send`);
}

async function acceptQuote(id: string): Promise<void> {
  await apiClient.post(`/quotes/${id}/accept`);
}

async function rejectQuote(id: string, reason: string): Promise<void> {
  await apiClient.post(`/quotes/${id}/reject`, { reason });
}

async function downloadPdf(id: string): Promise<void> {
  const response = await apiClient.get(`/quotes/${id}/pdf`, { responseType: 'blob' });
  const blob = response.data as Blob;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `quote-${id}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const statusConfig: Record<string, { label: string; color: string }> = {
  draft: { label: 'Draft', color: 'bg-gray-400' },
  sent: { label: 'Sent', color: 'bg-blue-500' },
  viewed: { label: 'Viewed', color: 'bg-purple-500' },
  accepted: { label: 'Accepted', color: 'bg-emerald-500' },
  rejected: { label: 'Rejected', color: 'bg-red-500' },
  expired: { label: 'Expired', color: 'bg-amber-500' },
};

// ─── Component ──────────────────────────────────────────────────────────────

export default function QuotesPage() {
  const queryClient = useQueryClient();
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showDetailDialog, setShowDetailDialog] = useState<Quote | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [formData, setFormData] = useState({
    title: '',
    prospectId: '',
    validUntil: '',
    notes: '',
    lineItems: [{ productId: '', quantity: 1, unitPrice: 0, discount: 0 }],
  });

  const { data: quotesData, isLoading } = useQuery({
    queryKey: ['quotes', statusFilter],
    queryFn: () => fetchQuotes(statusFilter ? { status: statusFilter } : {}),
  });
  const quotes = quotesData?.data ?? [];

  const createMutation = useMutation({
    mutationFn: () =>
      createQuote({
        ...formData,
        lineItems: formData.lineItems.map((li) => ({
          ...li,
          quantity: Number(li.quantity),
          unitPrice: Number(li.unitPrice),
          discount: Number(li.discount),
        })),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quotes'] });
      setShowCreateDialog(false);
    },
  });

  const sendMutation = useMutation({
    mutationFn: sendQuote,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['quotes'] }),
  });

  const acceptMutation = useMutation({
    mutationFn: acceptQuote,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['quotes'] }),
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => rejectQuote(id, 'Rejected by user'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['quotes'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteQuote,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['quotes'] }),
  });

  const addLineItem = () => {
    setFormData((f) => ({
      ...f,
      lineItems: [...f.lineItems, { productId: '', quantity: 1, unitPrice: 0, discount: 0 }],
    }));
  };

  const removeLineItem = (idx: number) => {
    setFormData((f) => ({
      ...f,
      lineItems: f.lineItems.filter((_, i) => i !== idx),
    }));
  };

  const updateLineItem = (idx: number, field: string, value: string | number) => {
    setFormData((f) => ({
      ...f,
      lineItems: f.lineItems.map((li, i) => (i === idx ? { ...li, [field]: value } : li)),
    }));
  };

  const columns: ColumnDef<Quote>[] = [
    {
      id: 'quoteNumber',
      header: 'Quote #',
      accessorKey: 'quoteNumber',
      sortable: true,
      cell: (row) => (
        <button
          onClick={() => setShowDetailDialog(row)}
          className="text-sm font-mono font-medium text-[var(--color-primary)] hover:underline"
        >
          {row.quoteNumber}
        </button>
      ),
    },
    {
      id: 'title',
      header: 'Title',
      accessorKey: 'title',
      sortable: true,
      cell: (row) => <span className="text-sm text-[var(--color-text)]">{row.title}</span>,
    },
    {
      id: 'prospect',
      header: 'Prospect',
      cell: (row) => (
        <span className="text-sm text-[var(--color-text-muted)]">
          {row.prospect ? `${row.prospect.firstName} ${row.prospect.lastName}` : '—'}
        </span>
      ),
    },
    {
      id: 'total',
      header: 'Total',
      accessorKey: 'totalAmount',
      sortable: true,
      cell: (row) => (
        <span className="text-sm font-semibold text-[var(--color-text)]">
          {new Intl.NumberFormat('en-US', { style: 'currency', currency: row.currency }).format(
            row.totalAmount,
          )}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      accessorKey: 'status',
      sortable: true,
      cell: (row) => {
        const cfg = statusConfig[row.status] ?? statusConfig.draft;
        return (
          <div className="flex items-center gap-1.5">
            <span className={cn('w-2 h-2 rounded-full', cfg.color)} />
            <span className="text-xs font-medium text-[var(--color-text-muted)] capitalize">
              {cfg.label}
            </span>
          </div>
        );
      },
    },
    {
      id: 'validUntil',
      header: 'Valid Until',
      cell: (row) => (
        <span className="text-xs text-[var(--color-text-muted)]">
          {row.validUntil ? new Date(row.validUntil).toLocaleDateString() : '—'}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: (row) => (
        <div className="flex items-center gap-1 justify-end">
          {row.status === 'draft' && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => sendMutation.mutate(row.id)}
              title="Send"
            >
              <Send className="w-3.5 h-3.5 text-blue-500" />
            </Button>
          )}
          {(row.status === 'sent' || row.status === 'viewed') && (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => acceptMutation.mutate(row.id)}
                title="Accept"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => rejectMutation.mutate(row.id)}
                title="Reject"
              >
                <XCircle className="w-3.5 h-3.5 text-red-500" />
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => downloadPdf(row.id)}
            title="Download PDF"
          >
            <Download className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              if (confirm('Delete this quote?')) deleteMutation.mutate(row.id);
            }}
            className="text-[var(--color-error)]"
            title="Delete"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: 'hsl(var(--primary)/0.12)' }}
          >
            <FileText className="w-5 h-5" style={{ color: 'var(--color-primary)' }} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[var(--color-text)]">Quotes</h1>
            <p className="text-sm text-[var(--color-text-muted)]">
              Create, manage, and send quotes to prospects.
            </p>
          </div>
        </div>
      </div>

      {/* Status filters */}
      <div className="flex gap-2 flex-wrap">
        {['', 'draft', 'sent', 'viewed', 'accepted', 'rejected', 'expired'].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={cn(
              'px-3 py-1.5 text-xs rounded-full font-medium transition-all',
              statusFilter === s
                ? 'bg-[var(--color-primary)] text-white'
                : 'bg-[var(--color-surface-2)] text-[var(--color-text-muted)] hover:bg-[var(--color-border)]',
            )}
          >
            {s === '' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        <DataTable
          data={quotes}
          columns={columns}
          isLoading={isLoading}
          searchPlaceholder="Search quotes…"
          emptyMessage="No quotes yet. Create your first quote."
          toolbar={
            <Button variant="primary" size="sm" onClick={() => setShowCreateDialog(true)}>
              <Plus className="w-4 h-4 mr-1.5" />
              New Quote
            </Button>
          }
        />
      </div>

      {/* Create Dialog */}
      <Dialog
        open={showCreateDialog}
        onClose={() => setShowCreateDialog(false)}
        title="Create New Quote"
        size="xl"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
        >
          <Input
            label="Title"
            value={formData.title}
            onChange={(e) => setFormData((f) => ({ ...f, title: e.target.value }))}
            placeholder="Enterprise License – Q4 2026"
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Prospect ID"
              value={formData.prospectId}
              onChange={(e) => setFormData((f) => ({ ...f, prospectId: e.target.value }))}
              placeholder="Prospect UUID"
              required
            />
            <Input
              label="Valid Until"
              type="date"
              value={formData.validUntil}
              onChange={(e) => setFormData((f) => ({ ...f, validUntil: e.target.value }))}
            />
          </div>

          {/* Line Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-[var(--color-text)]">Line Items</label>
              <Button variant="ghost" size="sm" type="button" onClick={addLineItem}>
                <Plus className="w-3 h-3 mr-1" /> Add Item
              </Button>
            </div>
            <div className="space-y-2">
              {formData.lineItems.map((li, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-4">
                    <Input
                      placeholder="Product ID"
                      value={li.productId}
                      onChange={(e) => updateLineItem(idx, 'productId', e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      placeholder="Qty"
                      min="1"
                      value={li.quantity}
                      onChange={(e) => updateLineItem(idx, 'quantity', e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="Price"
                      value={li.unitPrice}
                      onChange={(e) => updateLineItem(idx, 'unitPrice', e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      placeholder="Disc %"
                      value={li.discount}
                      onChange={(e) => updateLineItem(idx, 'discount', e.target.value)}
                    />
                  </div>
                  <div className="col-span-1">
                    {formData.lineItems.length > 1 && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        type="button"
                        onClick={() => removeLineItem(idx)}
                        className="text-[var(--color-error)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Textarea
            label="Notes"
            value={formData.notes}
            onChange={(e) => setFormData((f) => ({ ...f, notes: e.target.value }))}
            placeholder="Additional terms or notes…"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" type="button" onClick={() => setShowCreateDialog(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={createMutation.isPending}>
              Create Quote
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Detail Dialog */}
      {showDetailDialog && (
        <Dialog
          open={!!showDetailDialog}
          onClose={() => setShowDetailDialog(null)}
          title={`Quote ${showDetailDialog.quoteNumber}`}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-[var(--color-text-muted)]">Title</p>
                <p className="font-medium text-[var(--color-text)]">{showDetailDialog.title}</p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">Status</p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={cn(
                      'w-2 h-2 rounded-full',
                      statusConfig[showDetailDialog.status]?.color,
                    )}
                  />
                  <span className="font-medium capitalize">{showDetailDialog.status}</span>
                </div>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">Prospect</p>
                <p className="font-medium text-[var(--color-text)]">
                  {showDetailDialog.prospect
                    ? `${showDetailDialog.prospect.firstName} ${showDetailDialog.prospect.lastName}`
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">Total</p>
                <p className="font-bold text-lg text-[var(--color-text)]">
                  {new Intl.NumberFormat('en-US', {
                    style: 'currency',
                    currency: showDetailDialog.currency,
                  }).format(showDetailDialog.totalAmount)}
                </p>
              </div>
            </div>
            {showDetailDialog.notes && (
              <div>
                <p className="text-sm text-[var(--color-text-muted)]">Notes</p>
                <p className="text-sm text-[var(--color-text)] mt-0.5">{showDetailDialog.notes}</p>
              </div>
            )}
            <div className="flex gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => downloadPdf(showDetailDialog.id)}>
                <Download className="w-4 h-4 mr-1" /> Download PDF
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowDetailDialog(null)}>
                Close
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
