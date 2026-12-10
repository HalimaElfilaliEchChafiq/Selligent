'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Package,
  Plus,
  Pencil,
  Trash2,
  DollarSign,
  Tag,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { useTenant } from '@/hooks/use-tenant';
import { DataTable, type ColumnDef } from '@/components/data/data-table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

// ─── Types ──────────────────────────────────────────────────────────────────

interface Product {
  id: string;
  name: string;
  description?: string;
  sku?: string;
  type: 'product' | 'service';
  /** Unit price excluding tax — the API returns decimals as strings */
  unitPrice: number | string;
  taxRate?: number | string;
  currency: string;
  metadata?: { sku?: string } & Record<string, unknown>;
  isActive: boolean;
  categoryId?: string;
  category?: { id: string; name: string };
  imageUrl?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

interface PaginatedResult<T> {
  data: T[];
  meta: { total: number; page: number; pageSize: number; totalPages: number };
}

// ─── API ────────────────────────────────────────────────────────────────────

async function fetchProducts(
  params: Record<string, string> = {},
): Promise<PaginatedResult<Product>> {
  const { data } = await apiClient.get<PaginatedResult<Product>>('/products', {
    params: { pageSize: '100', ...params },
  });
  return data;
}

async function createProduct(dto: Record<string, unknown>): Promise<Product> {
  const { data } = await apiClient.post<Product>('/products', dto);
  return data;
}

async function updateProduct(id: string, dto: Record<string, unknown>): Promise<Product> {
  const { data } = await apiClient.patch<Product>(`/products/${id}`, dto);
  return data;
}

/** Form state → API payload (price is `unitPrice`, sku lives in metadata) */
function toApiPayload(
  form: {
    name: string;
    description: string;
    sku: string;
    type: 'product' | 'service';
    price: string;
    currency: string;
    isActive: boolean;
  },
  existingMetadata?: Record<string, unknown>,
): Record<string, unknown> {
  return {
    name: form.name,
    description: form.description,
    type: form.type,
    unitPrice: Number(form.price),
    currency: form.currency,
    isActive: form.isActive,
    metadata: { ...(existingMetadata ?? {}), sku: form.sku || undefined },
  };
}

async function deleteProduct(id: string): Promise<void> {
  await apiClient.delete(`/products/${id}`);
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function ProductsPage() {
  const queryClient = useQueryClient();
  const [showDialog, setShowDialog] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  let tenantCurrency = 'USD';
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    tenantCurrency = useTenant().tenant?.defaultCurrency ?? 'USD';
  } catch {
    // outside TenantProvider
  }
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    sku: '',
    type: 'product' as 'product' | 'service',
    price: '',
    currency: tenantCurrency,
    isActive: true,
  });

  const { data: productsData, isLoading } = useQuery({
    queryKey: ['products'],
    queryFn: () => fetchProducts(),
  });
  const products = productsData?.data ?? [];

  const createMutation = useMutation({
    mutationFn: () =>
      editingProduct
        ? updateProduct(editingProduct.id, toApiPayload(formData, editingProduct.metadata))
        : createProduct(toApiPayload(formData)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      closeDialog();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteProduct,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['products'] }),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (product: Product) => updateProduct(product.id, { isActive: !product.isActive }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['products'] }),
  });

  const openCreateDialog = () => {
    setEditingProduct(null);
    setFormData({
      name: '',
      description: '',
      sku: '',
      type: 'product',
      price: '',
      currency: tenantCurrency,
      isActive: true,
    });
    setShowDialog(true);
  };

  const openEditDialog = (product: Product) => {
    setEditingProduct(product);
    setFormData({
      name: product.name,
      description: product.description ?? '',
      sku: product.metadata?.sku ?? '',
      type: product.type,
      price: String(Number(product.unitPrice)),
      currency: product.currency,
      isActive: product.isActive,
    });
    setShowDialog(true);
  };

  const closeDialog = () => {
    setShowDialog(false);
    setEditingProduct(null);
  };

  const columns: ColumnDef<Product>[] = [
    {
      id: 'name',
      header: 'Product',
      accessorKey: 'name',
      sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[hsl(var(--primary)/0.08)] flex items-center justify-center text-[var(--color-primary)]">
            <Package className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-medium text-[var(--color-text)]">{row.name}</p>
            {row.metadata?.sku && (
              <p className="text-xs text-[var(--color-text-muted)]">SKU: {row.metadata.sku}</p>
            )}
          </div>
        </div>
      ),
    },
    {
      id: 'type',
      header: 'Type',
      accessorKey: 'type',
      sortable: true,
      cell: (row) => (
        <Badge variant="secondary" className="capitalize text-xs">
          {row.type}
        </Badge>
      ),
    },
    {
      id: 'price',
      header: 'Price (excl. tax)',
      accessorKey: 'unitPrice',
      sortable: true,
      cell: (row) => (
        <span className="text-sm font-semibold text-[var(--color-text)]">
          {new Intl.NumberFormat('fr-FR', { style: 'currency', currency: row.currency }).format(
            Number(row.unitPrice),
          )}
        </span>
      ),
    },
    {
      id: 'category',
      header: 'Category',
      cell: (row) => (
        <span className="text-sm text-[var(--color-text-muted)]">{row.category?.name ?? '—'}</span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleActiveMutation.mutate(row);
          }}
          className="flex items-center gap-1.5 text-xs"
          title={row.isActive ? 'Click to deactivate' : 'Click to activate'}
        >
          {row.isActive ? (
            <>
              <ToggleRight className="w-5 h-5 text-emerald-500" />
              <span className="text-emerald-600 font-medium">Active</span>
            </>
          ) : (
            <>
              <ToggleLeft className="w-5 h-5 text-gray-400" />
              <span className="text-gray-500">Inactive</span>
            </>
          )}
        </button>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: (row) => (
        <div className="flex items-center gap-1 justify-end">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={(e) => {
              e.stopPropagation();
              openEditDialog(row);
            }}
            aria-label="Edit product"
          >
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={(e) => {
              e.stopPropagation();
              if (confirm('Delete this product?')) deleteMutation.mutate(row.id);
            }}
            aria-label="Delete product"
            className="text-[var(--color-error)]"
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
            <Package className="w-5 h-5" style={{ color: 'var(--color-primary)' }} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[var(--color-text)]">Products</h1>
            <p className="text-sm text-[var(--color-text-muted)]">
              Manage your product and service catalog.
            </p>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        <DataTable
          data={products}
          columns={columns}
          isLoading={isLoading}
          searchPlaceholder="Search products…"
          emptyMessage="No products yet. Create your first product to get started."
          toolbar={
            <Button variant="primary" size="sm" onClick={openCreateDialog}>
              <Plus className="w-4 h-4 mr-1.5" />
              Add Product
            </Button>
          }
        />
      </div>

      {/* Create/Edit Dialog */}
      <Dialog
        open={showDialog}
        onClose={closeDialog}
        title={editingProduct ? 'Edit Product' : 'New Product'}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
        >
          <Input
            label="Product Name"
            value={formData.name}
            onChange={(e) => setFormData((f) => ({ ...f, name: e.target.value }))}
            placeholder="Enterprise CRM License"
            required
          />
          <Textarea
            label="Description"
            value={formData.description}
            onChange={(e) => setFormData((f) => ({ ...f, description: e.target.value }))}
            placeholder="Describe the product or service…"
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="SKU"
              value={formData.sku}
              onChange={(e) => setFormData((f) => ({ ...f, sku: e.target.value }))}
              placeholder="CRM-ENT-001"
            />
            <div>
              <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                Type
              </label>
              <select
                value={formData.type}
                onChange={(e) =>
                  setFormData((f) => ({ ...f, type: e.target.value as 'product' | 'service' }))
                }
                className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] text-[var(--color-text)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
              >
                <option value="product">Product</option>
                <option value="service">Service</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Price"
              type="number"
              step="0.01"
              min="0"
              value={formData.price}
              onChange={(e) => setFormData((f) => ({ ...f, price: e.target.value }))}
              placeholder="99.00"
              required
              leftIcon={<DollarSign className="w-4 h-4" />}
            />
            <div>
              <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                Currency
              </label>
              <select
                value={formData.currency}
                onChange={(e) => setFormData((f) => ({ ...f, currency: e.target.value }))}
                className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] text-[var(--color-text)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="MAD">MAD</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" type="button" onClick={closeDialog}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={createMutation.isPending}>
              {editingProduct ? 'Save Changes' : 'Create Product'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
