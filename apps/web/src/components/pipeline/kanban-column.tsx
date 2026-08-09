'use client';

import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus, Trophy, X } from 'lucide-react';
import { cn, formatCompactNumber } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { OpportunityCard } from './opportunity-card';
import type { PipelineStage, Opportunity } from '@/lib/pipeline-api';

interface KanbanColumnProps {
  stage: PipelineStage;
  opportunities: Opportunity[];
  onAddOpportunity: (stageId: string) => void;
  onCardClick: (opportunity: Opportunity) => void;
  onCardDelete: (id: string) => void;
  isOver?: boolean;
}

export function KanbanColumn({
  stage,
  opportunities,
  onAddOpportunity,
  onCardClick,
  onCardDelete,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });

  const totalValue = opportunities.reduce((sum, o) => sum + (o.value ?? 0), 0);

  const stageColor = stage.color ?? '#94a3b8';

  return (
    <div
      className="flex flex-col w-72 shrink-0 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-2)] overflow-hidden"
      style={{ minHeight: '480px' }}
    >
      {/* Column header */}
      <div
        className="px-4 pt-4 pb-3 border-b border-[var(--color-border)]"
        style={{ background: 'var(--color-surface)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {/* Stage color dot */}
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: stageColor }}
            />
            <h3
              className="text-sm font-semibold text-[var(--color-text)] truncate"
              title={stage.name}
            >
              {stage.name}
            </h3>
            {stage.isWon && <Trophy className="w-3.5 h-3.5 text-[var(--color-warning)] shrink-0" />}
          </div>

          {/* Count badge */}
          <span className="shrink-0 flex items-center justify-center w-6 h-6 rounded-full bg-[var(--color-surface-2)] text-xs font-bold text-[var(--color-text-muted)] border border-[var(--color-border)]">
            {opportunities.length}
          </span>
        </div>

        {/* Aggregates row */}
        <div className="mt-1.5 flex items-center justify-between">
          <p className="text-xs text-[var(--color-text-muted)]">
            {opportunities.length === 0 ? 'No deals' : `${formatCompactNumber(totalValue)} total`}
          </p>
          <p className="text-xs text-[var(--color-text-muted)]">{stage.probability}% prob.</p>
        </div>
      </div>

      {/* Drop zone + cards */}
      <div
        ref={setNodeRef}
        className={cn(
          'flex-1 p-3 flex flex-col gap-3 overflow-y-auto transition-colors duration-150',
          isOver && 'bg-[hsl(var(--primary)/0.05)]',
        )}
        style={{ scrollbarWidth: 'thin' }}
      >
        <SortableContext
          items={opportunities.map((o) => o.id)}
          strategy={verticalListSortingStrategy}
        >
          {opportunities.map((opportunity) => (
            <OpportunityCard
              key={opportunity.id}
              opportunity={opportunity}
              onClick={onCardClick}
              onDelete={onCardDelete}
            />
          ))}
        </SortableContext>

        {/* Empty state */}
        {opportunities.length === 0 && !isOver && (
          <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center mb-2"
              style={{ backgroundColor: `${stageColor}20` }}
            >
              <X className="w-4 h-4" style={{ color: stageColor }} />
            </div>
            <p className="text-xs text-[var(--color-text-muted)]">No deals here yet</p>
          </div>
        )}

        {/* Drop indicator */}
        {isOver && opportunities.length === 0 && (
          <div
            className="flex-1 rounded-xl border-2 border-dashed flex items-center justify-center min-h-[80px]"
            style={{ borderColor: stageColor, backgroundColor: `${stageColor}10` }}
          >
            <p className="text-xs font-medium" style={{ color: stageColor }}>
              Drop here
            </p>
          </div>
        )}
      </div>

      {/* Add button */}
      <div className="p-3 pt-0">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start gap-2 text-[var(--color-text-muted)] hover:text-[var(--color-text)] border border-dashed border-[var(--color-border)] hover:border-[var(--color-primary)]"
          onClick={() => onAddOpportunity(stage.id)}
          id={`add-opportunity-${stage.id}`}
        >
          <Plus className="w-4 h-4" />
          Add opportunity
        </Button>
      </div>
    </div>
  );
}
