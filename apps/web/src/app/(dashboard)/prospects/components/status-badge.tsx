'use client';

import { Badge } from '@/components/ui/badge';
import { ProspectStatus } from '../types';

const STATUS_CONFIG: Record<
  ProspectStatus,
  { label: string; variant: 'info' | 'warning' | 'primary' | 'success' | 'error' }
> = {
  [ProspectStatus.NEW]: { label: 'New', variant: 'info' },
  [ProspectStatus.CONTACTED]: { label: 'Contacted', variant: 'warning' },
  [ProspectStatus.QUALIFIED]: { label: 'Qualified', variant: 'primary' },
  [ProspectStatus.CONVERTED]: { label: 'Converted', variant: 'success' },
  [ProspectStatus.LOST]: { label: 'Lost', variant: 'error' },
};

interface StatusBadgeProps {
  status: ProspectStatus;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG[ProspectStatus.NEW];
  return (
    <Badge variant={config.variant} dot className={className}>
      {config.label}
    </Badge>
  );
}
