'use client';

import { cn } from '@/lib/utils';
import { formatCompactNumber } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

interface StatCardProps {
  label: string;
  value: number | string;
  icon: string;
  change?: number; // % change vs previous period
  format?: 'number' | 'currency' | 'percent' | 'ms';
  accent?: 'purple' | 'emerald' | 'blue' | 'amber' | 'rose';
  isLoading?: boolean;
  live?: boolean;
  /** ISO 4217 code used when format is 'currency' (tenant currency). */
  currency?: string;
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function formatValue(
  value: number | string,
  format: StatCardProps['format'],
  currency = 'EUR',
): string {
  if (typeof value === 'string') return value;
  switch (format) {
    case 'currency':
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency,
        notation: 'compact',
      }).format(value);
    case 'percent':
      return `${value.toFixed(1)}%`;
    case 'ms':
      return value < 1000 ? `${Math.round(value)}ms` : `${(value / 1000).toFixed(1)}s`;
    default:
      return formatCompactNumber(value);
  }
}

// ─── Accent palette ───────────────────────────────────────────────────────────

const ACCENT_STYLES: Record<
  NonNullable<StatCardProps['accent']>,
  { bg: string; text: string; glow: string }
> = {
  purple: {
    bg: 'bg-[rgba(96,70,209,0.12)]',
    text: 'text-[#6046d1]',
    glow: 'shadow-[0_0_20px_rgba(96,70,209,0.15)]',
  },
  emerald: {
    bg: 'bg-[rgba(16,185,129,0.12)]',
    text: 'text-emerald-500',
    glow: 'shadow-[0_0_20px_rgba(16,185,129,0.12)]',
  },
  blue: {
    bg: 'bg-[rgba(59,130,246,0.12)]',
    text: 'text-blue-500',
    glow: 'shadow-[0_0_20px_rgba(59,130,246,0.12)]',
  },
  amber: {
    bg: 'bg-[rgba(245,158,11,0.12)]',
    text: 'text-amber-500',
    glow: 'shadow-[0_0_20px_rgba(245,158,11,0.12)]',
  },
  rose: {
    bg: 'bg-[rgba(244,63,94,0.12)]',
    text: 'text-rose-500',
    glow: 'shadow-[0_0_20px_rgba(244,63,94,0.12)]',
  },
};

// ─── Stat Card ────────────────────────────────────────────────────────────────

export function StatCard({
  label,
  value,
  icon,
  change,
  format = 'number',
  accent = 'purple',
  isLoading = false,
  live = false,
  currency,
}: StatCardProps) {
  const styles = ACCENT_STYLES[accent];
  const isPositive = change !== undefined && change >= 0;

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border border-[var(--color-border)]',
        'bg-[var(--color-surface)] p-6 transition-all duration-300',
        'hover:-translate-y-1 hover:shadow-xl',
        styles.glow,
      )}
    >
      {/* Gradient accent stripe */}
      <div
        className="absolute top-0 left-0 right-0 h-0.5 rounded-t-2xl"
        style={{ background: 'linear-gradient(90deg, #6046d1, #8b5cf6)' }}
      />

      {/* Live indicator */}
      {live && (
        <span className="absolute top-4 right-4 flex items-center gap-1 text-xs text-emerald-400 font-medium">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          Live
        </span>
      )}

      <div className="flex items-start justify-between gap-4">
        {/* Icon */}
        <div
          className={cn('flex h-11 w-11 items-center justify-center rounded-xl text-xl', styles.bg)}
        >
          {icon}
        </div>

        {/* Change badge */}
        {change !== undefined && (
          <div
            className={cn(
              'flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold',
              isPositive ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500',
            )}
          >
            <span>{isPositive ? '↑' : '↓'}</span>
            <span>{Math.abs(change).toFixed(1)}%</span>
          </div>
        )}
      </div>

      {/* Value */}
      <div className="mt-4">
        {isLoading ? (
          <div className="h-9 w-28 rounded-lg bg-[var(--color-border)] animate-pulse" />
        ) : (
          <div
            className={cn('text-3xl font-bold tabular-nums tracking-tight', styles.text)}
            aria-live="polite"
          >
            {formatValue(
              typeof value === 'number' ? value : parseFloat(String(value)),
              format,
              currency,
            )}
          </div>
        )}
        <p className="mt-1 text-sm text-[var(--color-text-muted)] font-medium">{label}</p>
      </div>
    </div>
  );
}
