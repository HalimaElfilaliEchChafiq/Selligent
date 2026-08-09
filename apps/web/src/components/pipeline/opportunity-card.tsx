'use client';

import { format, isPast, parseISO } from 'date-fns';
import {
  Calendar,
  TrendingUp,
  User,
  MoreHorizontal,
  Trash2,
  Edit,
  GripVertical,
} from 'lucide-react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { cn, getInitials, formatCompactNumber } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import type { Opportunity } from '@/lib/pipeline-api';

interface OpportunityCardProps {
  opportunity: Opportunity;
  onClick: (opportunity: Opportunity) => void;
  onDelete: (id: string) => void;
  isDragging?: boolean;
}

export function OpportunityCard({
  opportunity,
  onClick,
  onDelete,
  isDragging = false,
}: OpportunityCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging: isSortableDragging,
  } = useSortable({ id: opportunity.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isOverdue =
    opportunity.closeDate &&
    isPast(parseISO(opportunity.closeDate)) &&
    opportunity.status === 'open';

  const prospectName =
    `${opportunity.prospect?.firstName ?? ''} ${opportunity.prospect?.lastName ?? ''}`.trim();
  const company = opportunity.prospect?.company;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group relative rounded-xl border border-[var(--color-border)]',
        'bg-[var(--color-surface)] shadow-[var(--shadow-sm)]',
        'transition-all duration-200',
        'hover:shadow-[var(--shadow-md)] hover:border-[hsl(var(--primary)/0.3)]',
        (isSortableDragging || isDragging) && 'opacity-50 scale-95 rotate-1',
      )}
    >
      {/* Drag handle */}
      <button
        {...attributes}
        {...listeners}
        className={cn(
          'absolute left-2 top-1/2 -translate-y-1/2 p-1 rounded',
          'text-[var(--color-text-muted)] opacity-0 group-hover:opacity-100',
          'hover:bg-[var(--color-surface-2)] transition-opacity duration-150',
          'cursor-grab active:cursor-grabbing',
        )}
        aria-label="Drag to reorder"
      >
        <GripVertical className="w-4 h-4" />
      </button>

      {/* Card content — click area */}
      <button
        className="w-full text-left p-4 pl-8 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
        onClick={() => onClick(opportunity)}
        aria-label={`Open ${opportunity.title}`}
      >
        {/* Title */}
        <p className="text-sm font-semibold text-[var(--color-text)] line-clamp-2 pr-8 leading-snug">
          {opportunity.title}
        </p>

        {/* Prospect */}
        <div className="mt-1.5 flex items-center gap-1.5">
          <div className="w-5 h-5 rounded-full bg-[hsl(var(--primary)/0.12)] flex items-center justify-center shrink-0">
            <span className="text-[9px] font-bold text-[var(--color-primary)]">
              {getInitials(prospectName || 'U')}
            </span>
          </div>
          <p className="text-xs text-[var(--color-text-muted)] truncate">
            {prospectName || 'Unknown prospect'}
            {company && <span className="text-[var(--color-border)]"> · </span>}
            {company && <span>{company}</span>}
          </p>
        </div>

        {/* Metrics row */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            {/* Value */}
            {opportunity.value != null && (
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold text-[var(--color-text)]">
                  {opportunity.currency} {formatCompactNumber(opportunity.value)}
                </span>
              </div>
            )}

            {/* Probability pill */}
            {opportunity.probability != null && (
              <div className="flex items-center gap-1">
                <TrendingUp className="w-3 h-3 text-[var(--color-text-muted)]" />
                <span className="text-xs text-[var(--color-text-muted)]">
                  {Math.round(opportunity.probability)}%
                </span>
              </div>
            )}
          </div>

          {/* Close date */}
          {opportunity.closeDate && (
            <div
              className={cn(
                'flex items-center gap-1 text-xs',
                isOverdue ? 'text-[var(--color-error)]' : 'text-[var(--color-text-muted)]',
              )}
            >
              <Calendar className="w-3 h-3" />
              <span>{format(parseISO(opportunity.closeDate), 'MMM d')}</span>
            </div>
          )}
        </div>

        {/* Assignee + overdue badge */}
        <div className="mt-2.5 flex items-center justify-between">
          {opportunity.assignedTo ? (
            <div className="flex items-center gap-1.5">
              {opportunity.assignedTo.avatarUrl ? (
                <img
                  src={opportunity.assignedTo.avatarUrl}
                  alt=""
                  className="w-5 h-5 rounded-full object-cover"
                />
              ) : (
                <div className="w-5 h-5 rounded-full bg-[var(--color-surface-2)] flex items-center justify-center">
                  <User className="w-3 h-3 text-[var(--color-text-muted)]" />
                </div>
              )}
              <span className="text-xs text-[var(--color-text-muted)] truncate max-w-[100px]">
                {opportunity.assignedTo.firstName}
              </span>
            </div>
          ) : (
            <span />
          )}

          {isOverdue && (
            <Badge variant="error" className="text-[10px] py-0">
              Overdue
            </Badge>
          )}
        </div>
      </button>

      {/* Context menu — top right */}
      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
        <div className="relative" data-menu>
          <button
            className="p-1 rounded hover:bg-[var(--color-surface-2)] text-[var(--color-text-muted)] transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              const menu = e.currentTarget.nextElementSibling as HTMLElement;
              if (menu) menu.classList.toggle('hidden');
            }}
            aria-label="More actions"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          <div className="hidden absolute right-0 top-7 w-36 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-lg)] z-10 py-1">
            <button
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[var(--color-text)] hover:bg-[var(--color-surface-2)] transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                onClick(opportunity);
              }}
            >
              <Edit className="w-3.5 h-3.5" /> Edit
            </button>
            <button
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[var(--color-error)] hover:bg-[hsl(var(--error)/0.08)] transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(opportunity.id);
              }}
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Ghost placeholder shown while a card is being dragged */
export function OpportunityCardGhost({ title }: { title: string }) {
  return (
    <div className="rounded-xl border-2 border-dashed border-[hsl(var(--primary)/0.3)] bg-[hsl(var(--primary)/0.04)] p-4 h-24 flex items-center justify-center">
      <p className="text-xs text-[var(--color-primary)] font-medium truncate">{title}</p>
    </div>
  );
}
