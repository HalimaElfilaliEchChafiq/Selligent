'use client';

import { useEffect, useRef } from 'react';
import { format, parseISO, isPast } from 'date-fns';
import {
  X,
  Calendar,
  TrendingUp,
  DollarSign,
  User,
  Building2,
  Mail,
  Tag,
  Clock,
  Trophy,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { cn, getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Opportunity, PipelineStage } from '@/lib/pipeline-api';

interface OpportunityDrawerProps {
  opportunity: Opportunity | null;
  stages: PipelineStage[];
  open: boolean;
  onClose: () => void;
  onEdit: (opportunity: Opportunity) => void;
  onDelete: (id: string) => void;
}

const STATUS_CONFIG = {
  open: { label: 'Open', variant: 'info' as const },
  won: { label: 'Won', variant: 'success' as const },
  lost: { label: 'Lost', variant: 'error' as const },
  on_hold: { label: 'On Hold', variant: 'warning' as const },
};

function DetailRow({
  icon: Icon,
  label,
  value,
  className,
}: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start gap-3', className)}>
      <div className="w-8 h-8 rounded-lg bg-[var(--color-surface-2)] flex items-center justify-center shrink-0 mt-0.5">
        <Icon className="w-4 h-4 text-[var(--color-text-muted)]" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-[var(--color-text-muted)] mb-0.5">{label}</p>
        <div className="text-sm font-medium text-[var(--color-text)]">{value}</div>
      </div>
    </div>
  );
}

export function OpportunityDrawer({
  opportunity,
  stages,
  open,
  onClose,
  onEdit,
  onDelete,
}: OpportunityDrawerProps) {
  const drawerRef = useRef<HTMLDivElement>(null);

  // Trap focus and handle Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  // Focus first focusable element
  useEffect(() => {
    if (open && drawerRef.current) {
      const el = drawerRef.current.querySelector<HTMLElement>('button, [href]');
      el?.focus();
    }
  }, [open]);

  if (!opportunity) return null;

  const stage = stages.find((s) => s.id === opportunity.stageId);
  const prospectName =
    `${opportunity.prospect?.firstName ?? ''} ${opportunity.prospect?.lastName ?? ''}`.trim();
  const statusConfig = STATUS_CONFIG[opportunity.status];
  const isOverdue =
    opportunity.closeDate &&
    isPast(parseISO(opportunity.closeDate)) &&
    opportunity.status === 'open';

  const weightedValue =
    opportunity.value != null && opportunity.probability != null
      ? (opportunity.value * opportunity.probability) / 100
      : null;

  return (
    <>
      {/* Backdrop */}
      <div
        className={cn(
          'fixed inset-0 bg-black/40 backdrop-blur-sm z-40 transition-opacity duration-300',
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none',
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer panel */}
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Opportunity: ${opportunity.title}`}
        className={cn(
          'fixed right-0 top-0 h-full w-full max-w-md z-50',
          'bg-[var(--color-surface)] border-l border-[var(--color-border)]',
          'shadow-[var(--shadow-xl)] flex flex-col',
          'transition-transform duration-300 ease-out',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 p-5 border-b border-[var(--color-border)]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              {stage && (
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: stage.color ?? '#94a3b8' }}
                />
              )}
              <Badge variant={statusConfig.variant}>{statusConfig.label}</Badge>
              {isOverdue && <Badge variant="error">Overdue</Badge>}
              {stage?.isWon && <Trophy className="w-4 h-4 text-[var(--color-warning)]" />}
            </div>
            <h2 className="text-base font-bold text-[var(--color-text)] leading-snug">
              {opportunity.title}
            </h2>
            {stage && <p className="text-xs text-[var(--color-text-muted)] mt-0.5">{stage.name}</p>}
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close">
            <X className="w-4 h-4" />
          </Button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Key metrics */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[var(--color-surface-2)] p-3 border border-[var(--color-border)]">
              <p className="text-xs text-[var(--color-text-muted)] mb-1">Deal Value</p>
              <p className="text-lg font-bold text-[var(--color-text)]">
                {opportunity.value != null
                  ? `${opportunity.currency} ${Number(opportunity.value).toLocaleString()}`
                  : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--color-surface-2)] p-3 border border-[var(--color-border)]">
              <p className="text-xs text-[var(--color-text-muted)] mb-1">Weighted</p>
              <p className="text-lg font-bold text-[hsl(var(--primary))]">
                {weightedValue != null
                  ? `${opportunity.currency} ${Math.round(weightedValue).toLocaleString()}`
                  : '—'}
              </p>
            </div>
          </div>

          {/* Probability bar */}
          {opportunity.probability != null && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-xs text-[var(--color-text-muted)]">Win probability</p>
                <p className="text-xs font-bold text-[var(--color-text)]">
                  {Math.round(opportunity.probability)}%
                </p>
              </div>
              <div className="h-2 w-full rounded-full bg-[var(--color-surface-2)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${opportunity.probability}%`,
                    backgroundColor:
                      opportunity.probability >= 70
                        ? 'hsl(var(--success))'
                        : opportunity.probability >= 40
                          ? 'hsl(var(--warning))'
                          : 'hsl(var(--error))',
                  }}
                />
              </div>
            </div>
          )}

          {/* Detail rows */}
          <div className="space-y-3">
            {/* Prospect */}
            <DetailRow
              icon={User}
              label="Prospect"
              value={
                <div>
                  <p>{prospectName || 'Unknown'}</p>
                  {opportunity.prospect?.email && (
                    <p className="text-xs text-[var(--color-text-muted)] font-normal mt-0.5">
                      {opportunity.prospect.email}
                    </p>
                  )}
                </div>
              }
            />

            {/* Company */}
            {opportunity.prospect?.company && (
              <DetailRow icon={Building2} label="Company" value={opportunity.prospect.company} />
            )}

            {/* Assignee */}
            <DetailRow
              icon={User}
              label="Assigned to"
              value={
                opportunity.assignedTo
                  ? `${opportunity.assignedTo.firstName} ${opportunity.assignedTo.lastName}`
                  : 'Unassigned'
              }
            />

            {/* Close date */}
            {opportunity.closeDate && (
              <DetailRow
                icon={Calendar}
                label="Expected close"
                value={
                  <span className={isOverdue ? 'text-[var(--color-error)]' : undefined}>
                    {format(parseISO(opportunity.closeDate), 'MMMM d, yyyy')}
                    {isOverdue && ' (overdue)'}
                  </span>
                }
              />
            )}

            {/* Currency */}
            <DetailRow icon={DollarSign} label="Currency" value={opportunity.currency} />

            {/* Created */}
            <DetailRow
              icon={Clock}
              label="Created"
              value={format(parseISO(opportunity.createdAt), 'MMM d, yyyy')}
            />

            {/* Won/Lost at */}
            {opportunity.wonAt && (
              <DetailRow
                icon={Trophy}
                label="Won on"
                value={format(parseISO(opportunity.wonAt), 'MMM d, yyyy')}
              />
            )}
            {opportunity.lostAt && (
              <DetailRow
                icon={AlertCircle}
                label="Lost on"
                value={format(parseISO(opportunity.lostAt), 'MMM d, yyyy')}
              />
            )}
          </div>

          {/* Description */}
          {opportunity.description && (
            <div>
              <p className="text-xs text-[var(--color-text-muted)] mb-2 font-medium uppercase tracking-wider">
                Notes
              </p>
              <p className="text-sm text-[var(--color-text)] bg-[var(--color-surface-2)] rounded-xl p-3 border border-[var(--color-border)] leading-relaxed whitespace-pre-wrap">
                {opportunity.description}
              </p>
            </div>
          )}

          {/* Lost reason */}
          {opportunity.lostReason && (
            <div>
              <p className="text-xs text-[var(--color-error)] mb-2 font-medium uppercase tracking-wider">
                Lost reason
              </p>
              <p className="text-sm text-[var(--color-text)] bg-[hsl(var(--error)/0.06)] rounded-xl p-3 border border-[hsl(var(--error)/0.2)]">
                {opportunity.lostReason}
              </p>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="p-4 border-t border-[var(--color-border)] flex items-center gap-3">
          <Button
            variant="primary"
            size="sm"
            className="flex-1"
            onClick={() => onEdit(opportunity)}
            id="drawer-edit-opportunity"
          >
            Edit opportunity
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              onDelete(opportunity.id);
              onClose();
            }}
            id="drawer-delete-opportunity"
          >
            Delete
          </Button>
        </div>
      </div>
    </>
  );
}
