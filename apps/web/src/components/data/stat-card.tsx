import { type ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

const statCardVariants = cva('rounded-xl border p-6 transition-all duration-200', {
  variants: {
    variant: {
      default: 'bg-[var(--color-surface)] border-[var(--color-border)] shadow-[var(--shadow-sm)]',
      primary:
        'bg-gradient-to-br from-[var(--color-primary)] to-[hsl(var(--primary)/0.8)] border-transparent text-white shadow-[var(--shadow-md)]',
      glass:
        'bg-[var(--color-surface)]/80 backdrop-blur-md border-[var(--color-border)] shadow-[var(--shadow-sm)]',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

export type TrendDirection = 'up' | 'down' | 'neutral';

export interface StatCardProps extends VariantProps<typeof statCardVariants> {
  title: string;
  value: string | number;
  description?: string;
  icon?: ReactNode;
  trend?: {
    value: number; // percentage
    direction: TrendDirection;
    label?: string;
  };
  className?: string;
}

const trendConfig: Record<
  TrendDirection,
  { icon: typeof TrendingUp; colorClass: string; label: string }
> = {
  up: { icon: TrendingUp, colorClass: 'text-[var(--color-success)]', label: 'Increase' },
  down: { icon: TrendingDown, colorClass: 'text-[var(--color-error)]', label: 'Decrease' },
  neutral: { icon: Minus, colorClass: 'text-[var(--color-text-muted)]', label: 'No change' },
};

function StatCard({ title, value, description, icon, trend, variant, className }: StatCardProps) {
  const isPrimary = variant === 'primary';

  const trendInfo = trend ? trendConfig[trend.direction] : null;
  const TrendIcon = trendInfo?.icon;

  return (
    <div className={cn(statCardVariants({ variant }), className)}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <p
            className={cn(
              'text-sm font-medium truncate',
              isPrimary ? 'text-white/80' : 'text-[var(--color-text-muted)]',
            )}
          >
            {title}
          </p>
          <p
            className={cn(
              'mt-1.5 text-3xl font-bold tracking-tight',
              isPrimary ? 'text-white' : 'text-[var(--color-text)]',
            )}
          >
            {value}
          </p>

          {(trend || description) && (
            <div className="mt-2 flex items-center gap-1.5 flex-wrap">
              {trend && TrendIcon && trendInfo && (
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 text-xs font-medium',
                    isPrimary ? 'text-white/80' : trendInfo.colorClass,
                  )}
                  aria-label={`${trendInfo.label}: ${trend.value}%`}
                >
                  <TrendIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  {trend.value}%
                </span>
              )}
              {description && (
                <span
                  className={cn(
                    'text-xs',
                    isPrimary ? 'text-white/70' : 'text-[var(--color-text-muted)]',
                  )}
                >
                  {description}
                </span>
              )}
            </div>
          )}
        </div>

        {icon && (
          <div
            className={cn(
              'shrink-0 flex items-center justify-center w-12 h-12 rounded-xl',
              isPrimary
                ? 'bg-white/20 text-white'
                : 'bg-[hsl(var(--primary)/0.1)] text-[var(--color-primary)]',
            )}
            aria-hidden="true"
          >
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}

export { StatCard };
