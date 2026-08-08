'use client';

import { cn } from '@/lib/utils';

interface AiScoreBarProps {
  score: number | null;
  showLabel?: boolean;
  className?: string;
}

function getScoreColor(score: number): string {
  if (score < 30) return 'bg-[var(--color-error)]';
  if (score < 70) return 'bg-[var(--color-warning)]';
  return 'bg-[var(--color-success)]';
}

function getScoreTextColor(score: number): string {
  if (score < 30) return 'text-[var(--color-error)]';
  if (score < 70) return 'text-[var(--color-warning)]';
  return 'text-[var(--color-success)]';
}

export function AiScoreBar({ score, showLabel = true, className }: AiScoreBarProps) {
  const normalizedScore = Math.min(100, Math.max(0, score ?? 0));

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div
        className="flex-1 h-1.5 rounded-full bg-[var(--color-surface-2)] overflow-hidden min-w-[48px]"
        role="progressbar"
        aria-valuenow={normalizedScore}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`AI Score: ${normalizedScore}`}
      >
        <div
          className={cn(
            'h-full rounded-full transition-all duration-500 ease-out',
            getScoreColor(normalizedScore),
          )}
          style={{ width: `${normalizedScore}%` }}
        />
      </div>
      {showLabel && (
        <span
          className={cn(
            'text-xs font-semibold tabular-nums min-w-[28px]',
            getScoreTextColor(normalizedScore),
          )}
        >
          {score !== null ? Math.round(normalizedScore) : '—'}
        </span>
      )}
    </div>
  );
}
