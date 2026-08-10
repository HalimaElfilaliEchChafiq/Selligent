import type { TenantStatus } from '@/lib/admin-api';

type StatusVariant =
  | TenantStatus
  | 'active'
  | 'suspended'
  | 'degraded'
  | 'unhealthy'
  | 'healthy'
  | 'up'
  | 'down'
  | 'trialing'
  | 'past_due'
  | 'cancelled'
  | 'paused';

const STATUS_CONFIG: Record<string, { label: string; bg: string; text: string; dot: string }> = {
  active: {
    label: 'Active',
    bg: 'hsl(142 71% 45% / 0.1)',
    text: 'hsl(142 71% 35%)',
    dot: 'hsl(142 71% 45%)',
  },
  healthy: {
    label: 'Healthy',
    bg: 'hsl(142 71% 45% / 0.1)',
    text: 'hsl(142 71% 35%)',
    dot: 'hsl(142 71% 45%)',
  },
  up: {
    label: 'Up',
    bg: 'hsl(142 71% 45% / 0.1)',
    text: 'hsl(142 71% 35%)',
    dot: 'hsl(142 71% 45%)',
  },
  trialing: {
    label: 'Trialing',
    bg: 'hsl(220 90% 60% / 0.1)',
    text: 'hsl(220 90% 45%)',
    dot: 'hsl(220 90% 60%)',
  },
  suspended: {
    label: 'Suspended',
    bg: 'hsl(38 92% 50% / 0.1)',
    text: 'hsl(38 92% 38%)',
    dot: 'hsl(38 92% 50%)',
  },
  degraded: {
    label: 'Degraded',
    bg: 'hsl(38 92% 50% / 0.1)',
    text: 'hsl(38 92% 38%)',
    dot: 'hsl(38 92% 50%)',
  },
  past_due: {
    label: 'Past Due',
    bg: 'hsl(38 92% 50% / 0.1)',
    text: 'hsl(38 92% 38%)',
    dot: 'hsl(38 92% 50%)',
  },
  paused: {
    label: 'Paused',
    bg: 'hsl(38 92% 50% / 0.1)',
    text: 'hsl(38 92% 38%)',
    dot: 'hsl(38 92% 50%)',
  },
  deleted: {
    label: 'Deleted',
    bg: 'hsl(0 84% 60% / 0.1)',
    text: 'hsl(0 84% 45%)',
    dot: 'hsl(0 84% 60%)',
  },
  unhealthy: {
    label: 'Unhealthy',
    bg: 'hsl(0 84% 60% / 0.1)',
    text: 'hsl(0 84% 45%)',
    dot: 'hsl(0 84% 60%)',
  },
  down: {
    label: 'Down',
    bg: 'hsl(0 84% 60% / 0.1)',
    text: 'hsl(0 84% 45%)',
    dot: 'hsl(0 84% 60%)',
  },
  cancelled: {
    label: 'Cancelled',
    bg: 'hsl(0 84% 60% / 0.1)',
    text: 'hsl(0 84% 45%)',
    dot: 'hsl(0 84% 60%)',
  },
};

interface StatusBadgeProps {
  status: StatusVariant;
  showDot?: boolean;
  className?: string;
}

export function StatusBadge({ status, showDot = true, className = '' }: StatusBadgeProps) {
  const cfg = STATUS_CONFIG[status] ?? {
    label: status,
    bg: 'hsl(220 14% 96%)',
    text: 'hsl(220 9% 46%)',
    dot: 'hsl(220 9% 46%)',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${className}`}
      style={{ background: cfg.bg, color: cfg.text }}
    >
      {showDot && (
        <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: cfg.dot }} />
      )}
      {cfg.label}
    </span>
  );
}
