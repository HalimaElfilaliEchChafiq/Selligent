import type { LucideIcon } from 'lucide-react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  delta?: number; // % change, positive = up
  deltaLabel?: string; // e.g. "vs last month"
  color?: string; // HSL values for icon bg, e.g. "258 90% 66%"
  prefix?: string; // e.g. "$"
  suffix?: string; // e.g. "%"
}

export function StatCard({
  label,
  value,
  icon: Icon,
  delta,
  deltaLabel = 'vs last month',
  color = '258 90% 66%',
  prefix,
  suffix,
}: StatCardProps) {
  const isPositive = delta !== undefined && delta > 0;
  const isNegative = delta !== undefined && delta < 0;
  const isNeutral = delta === undefined || delta === 0;

  return (
    <div
      className="rounded-xl border p-5 flex flex-col gap-3 transition-all duration-200 hover:shadow-md"
      style={{
        background: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>
          {label}
        </p>
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{
            background: `hsl(${color} / 0.12)`,
            color: `hsl(${color})`,
          }}
        >
          <Icon className="w-4.5 h-4.5" />
        </div>
      </div>

      {/* Value */}
      <p className="text-3xl font-bold tracking-tight" style={{ color: 'var(--color-text)' }}>
        {prefix}
        {typeof value === 'number' ? value.toLocaleString() : value}
        {suffix}
      </p>

      {/* Delta */}
      {delta !== undefined && (
        <div className="flex items-center gap-1.5">
          {isPositive && (
            <TrendingUp className="w-3.5 h-3.5" style={{ color: 'hsl(142 71% 45%)' }} />
          )}
          {isNegative && (
            <TrendingDown className="w-3.5 h-3.5" style={{ color: 'hsl(0 84% 60%)' }} />
          )}
          {isNeutral && (
            <Minus className="w-3.5 h-3.5" style={{ color: 'var(--color-text-muted)' }} />
          )}
          <span
            className="text-xs font-semibold"
            style={{
              color: isPositive
                ? 'hsl(142 71% 45%)'
                : isNegative
                  ? 'hsl(0 84% 60%)'
                  : 'var(--color-text-muted)',
            }}
          >
            {delta > 0 ? '+' : ''}
            {delta?.toFixed(1)}%
          </span>
          <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            {deltaLabel}
          </span>
        </div>
      )}
    </div>
  );
}
