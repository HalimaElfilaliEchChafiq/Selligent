'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { DashboardPeriod } from '@/lib/analytics-api';

// ─── Period selector ──────────────────────────────────────────────────────────

const PERIODS: Array<{ label: string; value: DashboardPeriod }> = [
  { label: 'Today', value: 'today' },
  { label: '7 days', value: '7d' },
  { label: '30 days', value: '30d' },
  { label: '90 days', value: '90d' },
  { label: '1 year', value: '1y' },
  { label: 'Custom', value: 'custom' },
];

interface PeriodSelectorProps {
  value: DashboardPeriod;
  onChange: (period: DashboardPeriod, from?: string, to?: string) => void;
}

export function PeriodSelector({ value, onChange }: PeriodSelectorProps) {
  const [showCustom, setShowCustom] = useState(false);
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const handlePeriod = (period: DashboardPeriod) => {
    if (period === 'custom') {
      setShowCustom(true);
    } else {
      setShowCustom(false);
      onChange(period);
    }
  };

  const applyCustom = () => {
    if (customFrom && customTo) {
      onChange('custom', customFrom, customTo);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Period pills */}
      <div className="flex flex-wrap gap-1.5">
        {PERIODS.map((p) => (
          <button
            key={p.value}
            id={`period-${p.value}`}
            onClick={() => handlePeriod(p.value)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150',
              value === p.value
                ? 'bg-[#6046d1] text-white shadow-sm'
                : 'bg-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Custom range picker */}
      {showCustom && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
          <div className="flex items-center gap-1.5">
            <label className="text-xs text-[var(--color-text-muted)]">From</label>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="rounded-lg border border-[var(--color-border)] bg-transparent px-2 py-1 text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[#6046d1]"
            />
          </div>
          <span className="text-xs text-[var(--color-text-muted)]">→</span>
          <div className="flex items-center gap-1.5">
            <label className="text-xs text-[var(--color-text-muted)]">To</label>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="rounded-lg border border-[var(--color-border)] bg-transparent px-2 py-1 text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[#6046d1]"
            />
          </div>
          <button
            onClick={applyCustom}
            disabled={!customFrom || !customTo}
            className="rounded-lg bg-[#6046d1] px-3 py-1 text-xs font-medium text-white disabled:opacity-50 hover:bg-[#4f38b8] transition-colors"
          >
            Apply
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Export toolbar ───────────────────────────────────────────────────────────

interface ExportToolbarProps {
  onExport: (format: 'csv' | 'pdf' | 'json') => void;
  isExporting?: boolean;
}

export function ExportToolbar({ onExport, isExporting }: ExportToolbarProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-[var(--color-text-muted)]">Export:</span>
      {(['csv', 'pdf', 'json'] as const).map((fmt) => (
        <button
          key={fmt}
          id={`export-${fmt}`}
          onClick={() => onExport(fmt)}
          disabled={isExporting}
          className={cn(
            'flex items-center gap-1.5 rounded-lg border border-[var(--color-border)]',
            'px-3 py-1.5 text-xs font-medium text-[var(--color-text-muted)]',
            'hover:border-[#6046d1] hover:text-[#6046d1] transition-all duration-150',
            'disabled:opacity-40',
          )}
        >
          {fmt === 'csv' && '📊'}
          {fmt === 'pdf' && '📄'}
          {fmt === 'json' && '{ }'}
          <span className="uppercase">{fmt}</span>
        </button>
      ))}
    </div>
  );
}

// ─── Live status badge ────────────────────────────────────────────────────────

interface LiveBadgeProps {
  isLive: boolean;
  lastUpdated: Date | null;
}

export function LiveBadge({ isLive, lastUpdated }: LiveBadgeProps) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1.5">
        {isLive ? (
          <>
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span className="text-xs font-medium text-emerald-500">Live</span>
          </>
        ) : (
          <>
            <span className="h-2 w-2 rounded-full bg-[var(--color-border)]" />
            <span className="text-xs text-[var(--color-text-muted)]">Offline</span>
          </>
        )}
      </div>
      {lastUpdated && (
        <span className="text-xs text-[var(--color-text-muted)]">
          Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      )}
    </div>
  );
}
