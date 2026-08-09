'use client';

import { useState, useCallback } from 'react';
import { Filter, X, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface PipelineFilters {
  assignedToId?: string;
  minValue?: number;
  maxValue?: number;
  closeDateFrom?: string;
  closeDateTo?: string;
}

interface PipelineFiltersBarProps {
  filters: PipelineFilters;
  onChange: (filters: PipelineFilters) => void;
  totalCount: number;
  filteredCount: number;
}

function FilterSection({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">
        {label}
      </p>
      {children}
    </div>
  );
}

export function PipelineFiltersBar({
  filters,
  onChange,
  totalCount,
  filteredCount,
}: PipelineFiltersBarProps) {
  const [panelOpen, setPanelOpen] = useState(false);

  const hasActiveFilters =
    Boolean(filters.assignedToId) ||
    filters.minValue != null ||
    filters.maxValue != null ||
    Boolean(filters.closeDateFrom) ||
    Boolean(filters.closeDateTo);

  const activeCount = [
    filters.assignedToId,
    filters.minValue != null ? 'min' : undefined,
    filters.maxValue != null ? 'max' : undefined,
    filters.closeDateFrom,
    filters.closeDateTo,
  ].filter(Boolean).length;

  const clearAll = useCallback(() => {
    onChange({});
    setPanelOpen(false);
  }, [onChange]);

  const inputClass =
    'w-full h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition-all';

  return (
    <div className="relative flex items-center gap-3">
      {/* Count info */}
      <p className="text-sm text-[var(--color-text-muted)]">
        <span className="font-semibold text-[var(--color-text)]">{filteredCount}</span>
        {filteredCount !== totalCount && <span> of {totalCount}</span>}{' '}
        {filteredCount === 1 ? 'deal' : 'deals'}
      </p>

      {/* Filter toggle */}
      <Button
        variant={hasActiveFilters ? 'primary' : 'outline'}
        size="sm"
        className="gap-2"
        onClick={() => setPanelOpen((p) => !p)}
        id="pipeline-filter-toggle"
        aria-expanded={panelOpen}
      >
        <Filter className="w-3.5 h-3.5" />
        Filters
        {activeCount > 0 && (
          <span className="flex items-center justify-center w-5 h-5 rounded-full bg-white/20 text-[10px] font-bold">
            {activeCount}
          </span>
        )}
        <ChevronDown
          className={cn('w-3.5 h-3.5 transition-transform duration-200', panelOpen && 'rotate-180')}
        />
      </Button>

      {/* Clear all */}
      {hasActiveFilters && (
        <button
          className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-error)] transition-colors flex items-center gap-1"
          onClick={clearAll}
        >
          <X className="w-3 h-3" /> Clear
        </button>
      )}

      {/* Dropdown panel */}
      {panelOpen && (
        <>
          {/* Click-away backdrop */}
          <div
            className="fixed inset-0 z-20"
            onClick={() => setPanelOpen(false)}
            aria-hidden="true"
          />

          <div
            className={cn(
              'absolute top-full left-0 mt-2 z-30 w-80',
              'rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]',
              'shadow-[var(--shadow-xl)] p-4 space-y-4',
              'animate-in fade-in zoom-in-95 duration-150',
            )}
            role="dialog"
            aria-label="Filter pipeline"
          >
            {/* Assignee filter */}
            <FilterSection label="Assigned to (User ID)">
              <Input
                id="filter-assigned-to"
                placeholder="Paste user UUID…"
                value={filters.assignedToId ?? ''}
                onChange={(e) =>
                  onChange({ ...filters, assignedToId: e.target.value || undefined })
                }
              />
            </FilterSection>

            {/* Value range */}
            <FilterSection label="Deal value">
              <div className="grid grid-cols-2 gap-2">
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--color-text-muted)]">
                    Min
                  </span>
                  <input
                    id="filter-min-value"
                    type="number"
                    min={0}
                    className={cn(inputClass, 'pl-8')}
                    placeholder="0"
                    value={filters.minValue ?? ''}
                    onChange={(e) =>
                      onChange({
                        ...filters,
                        minValue: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                  />
                </div>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--color-text-muted)]">
                    Max
                  </span>
                  <input
                    id="filter-max-value"
                    type="number"
                    min={0}
                    className={cn(inputClass, 'pl-8')}
                    placeholder="∞"
                    value={filters.maxValue ?? ''}
                    onChange={(e) =>
                      onChange({
                        ...filters,
                        maxValue: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                  />
                </div>
              </div>
            </FilterSection>

            {/* Close date range */}
            <FilterSection label="Expected close">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-[10px] text-[var(--color-text-muted)] mb-1">From</p>
                  <input
                    id="filter-close-from"
                    type="date"
                    className={inputClass}
                    value={filters.closeDateFrom ?? ''}
                    onChange={(e) =>
                      onChange({ ...filters, closeDateFrom: e.target.value || undefined })
                    }
                  />
                </div>
                <div>
                  <p className="text-[10px] text-[var(--color-text-muted)] mb-1">To</p>
                  <input
                    id="filter-close-to"
                    type="date"
                    className={inputClass}
                    value={filters.closeDateTo ?? ''}
                    onChange={(e) =>
                      onChange({ ...filters, closeDateTo: e.target.value || undefined })
                    }
                  />
                </div>
              </div>
            </FilterSection>

            {/* Actions */}
            <div className="flex justify-between pt-1 border-t border-[var(--color-border)]">
              <Button variant="ghost" size="sm" onClick={clearAll} disabled={!hasActiveFilters}>
                Clear all
              </Button>
              <Button variant="primary" size="sm" onClick={() => setPanelOpen(false)}>
                Apply
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
