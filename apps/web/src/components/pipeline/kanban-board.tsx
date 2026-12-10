'use client';

import { useState, useCallback, useMemo, useRef } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  pointerWithin,
  type DragStartEvent,
  type DragEndEvent,
  type DragOverEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, RefreshCw, Kanban, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { KanbanColumn } from './kanban-column';
import { OpportunityCard, OpportunityCardGhost } from './opportunity-card';
import { OpportunityDrawer } from './opportunity-drawer';
import { OpportunityForm } from './opportunity-form';
import { PipelineFiltersBar, type PipelineFilters } from './pipeline-filters';
import {
  usePipelineStages,
  useOpportunities,
  useMoveStage,
  useCreateOpportunity,
  useUpdateOpportunity,
  useDeleteOpportunity,
  pipelineKeys,
} from '@/hooks/use-pipeline';
import type { Opportunity, PaginatedOpportunities } from '@/lib/pipeline-api';

export function KanbanBoard() {
  const queryClient = useQueryClient();

  // ── Filters state ─────────────────────────────────────────────────────────
  const [filters, setFilters] = useState<PipelineFilters>({});

  // ── Data ──────────────────────────────────────────────────────────────────
  const {
    data: stages = [],
    isLoading: stagesLoading,
    error: stagesError,
    refetch: refetchStages,
  } = usePipelineStages();
  const {
    data: oppsData,
    isLoading: oppsLoading,
    error: oppsError,
    refetch: refetchOpps,
  } = useOpportunities({
    status: 'open',
    pageSize: 100, // API maximum
    ...filters,
  });

  const allOpportunities = oppsData?.data ?? [];
  const totalCount = oppsData?.meta.total ?? 0;

  // ── UI state ──────────────────────────────────────────────────────────────
  const [activeId, setActiveId] = useState<string | null>(null); // dragged card id
  const [overStageId, setOverStageId] = useState<string | null>(null); // column hovered over
  const [drawerOpportunity, setDrawerOpportunity] = useState<Opportunity | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formDefaultStageId, setFormDefaultStageId] = useState<string | undefined>();
  const [editingOpportunity, setEditingOpportunity] = useState<Opportunity | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Keep a ref to the pre-drag snapshot for rollback
  const preDropSnapshot = useRef<Opportunity[] | null>(null);

  // ── Mutations ─────────────────────────────────────────────────────────────
  const moveStage = useMoveStage();
  const createOpportunity = useCreateOpportunity();
  const updateOpportunity = useUpdateOpportunity();
  const deleteOpportunity = useDeleteOpportunity();

  // ── DnD sensors ───────────────────────────────────────────────────────────
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // ── Derive: group opportunities by stageId ────────────────────────────────
  const opportunitiesByStage = useMemo<Record<string, Opportunity[]>>(() => {
    const map: Record<string, Opportunity[]> = {};
    for (const stage of stages) {
      map[stage.id] = [];
    }
    for (const opp of allOpportunities) {
      if (opp.stageId in map) {
        map[opp.stageId].push(opp);
      }
    }
    return map;
  }, [stages, allOpportunities]);

  const activeOpportunity = activeId
    ? (allOpportunities.find((o) => o.id === activeId) ?? null)
    : null;

  // ── DnD handlers ──────────────────────────────────────────────────────────
  const handleDragStart = useCallback(
    ({ active }: DragStartEvent) => {
      setActiveId(active.id as string);
      // snapshot current state for rollback
      preDropSnapshot.current = [...allOpportunities];
    },
    [allOpportunities],
  );

  const handleDragOver = useCallback(({ over }: DragOverEvent) => {
    setOverStageId(over ? (over.id as string) : null);
  }, []);

  const handleDragEnd = useCallback(
    async ({ active, over }: DragEndEvent) => {
      setActiveId(null);
      setOverStageId(null);

      if (!over) return;

      const opportunityId = active.id as string;
      const movedOpportunity = allOpportunities.find((o) => o.id === opportunityId);
      if (!movedOpportunity) return;

      // Resolve target stage: over.id could be a stage (column droppable) or a card (sorted within column)
      const targetStageId = stages.some((s) => s.id === (over.id as string))
        ? (over.id as string)
        : allOpportunities.find((o) => o.id === (over.id as string))?.stageId;

      if (!targetStageId || targetStageId === movedOpportunity.stageId) return;

      // ── Optimistic update ───────────────────────────────────────────────
      const queryKey = pipelineKeys.opportunities({ status: 'open', pageSize: 100, ...filters });
      const previous = queryClient.getQueryData<PaginatedOpportunities>(queryKey);

      queryClient.setQueryData<PaginatedOpportunities>(queryKey, (old) => {
        if (!old) return old;
        return {
          ...old,
          data: old.data.map((o) =>
            o.id === opportunityId
              ? {
                  ...o,
                  stageId: targetStageId,
                  stage: stages.find((s) => s.id === targetStageId) ?? o.stage,
                }
              : o,
          ),
        };
      });

      try {
        await moveStage.mutateAsync({ id: opportunityId, stageId: targetStageId });
      } catch {
        // Rollback on failure
        queryClient.setQueryData(queryKey, previous);
        // Toast would go here if a notification store is available
      }
    },
    [allOpportunities, stages, filters, queryClient, moveStage],
  );

  // ── Form handlers ─────────────────────────────────────────────────────────
  const handleAddOpportunity = useCallback((stageId: string) => {
    setEditingOpportunity(null);
    setFormDefaultStageId(stageId);
    setFormOpen(true);
  }, []);

  const handleEditOpportunity = useCallback((opportunity: Opportunity) => {
    setEditingOpportunity(opportunity);
    setFormDefaultStageId(undefined);
    setDrawerOpportunity(null);
    setFormOpen(true);
  }, []);

  const handleFormSubmit = useCallback(
    async (values: {
      title: string;
      stageId: string;
      prospectId: string;
      value?: number;
      currency?: string;
      probability?: number;
      closeDate?: string;
      description?: string;
      assignedToId?: string;
    }) => {
      setIsSubmitting(true);
      try {
        if (editingOpportunity) {
          await updateOpportunity.mutateAsync({
            id: editingOpportunity.id,
            payload: {
              title: values.title,
              value: values.value,
              currency: values.currency,
              probability: values.probability,
              closeDate: values.closeDate ?? null,
              description: values.description,
              assignedToId: values.assignedToId || null,
            },
          });
        } else {
          await createOpportunity.mutateAsync({
            title: values.title,
            stageId: values.stageId,
            prospectId: values.prospectId,
            value: values.value,
            currency: values.currency ?? 'USD',
            probability: values.probability,
            closeDate: values.closeDate,
            description: values.description,
            assignedToId: values.assignedToId || undefined,
          });
        }
        setFormOpen(false);
        setEditingOpportunity(null);
      } finally {
        setIsSubmitting(false);
      }
    },
    [editingOpportunity, createOpportunity, updateOpportunity],
  );

  const handleDeleteOpportunity = useCallback(
    async (id: string) => {
      if (!confirm('Delete this opportunity? This cannot be undone.')) return;
      await deleteOpportunity.mutateAsync(id);
      if (drawerOpportunity?.id === id) setDrawerOpportunity(null);
    },
    [deleteOpportunity, drawerOpportunity],
  );

  // ── Loading / error states ─────────────────────────────────────────────────
  const isLoading = stagesLoading || oppsLoading;
  const error = stagesError ?? oppsError;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64 gap-3 text-[var(--color-text-muted)]">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-sm">Loading pipeline…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <div className="w-12 h-12 rounded-full bg-[hsl(var(--error)/0.1)] flex items-center justify-center">
          <AlertCircle className="w-6 h-6 text-[var(--color-error)]" />
        </div>
        <div className="text-center">
          <p className="text-sm font-medium text-[var(--color-text)]">Failed to load pipeline</p>
          <p className="text-xs text-[var(--color-text-muted)] mt-1">{(error as Error).message}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void refetchStages();
            void refetchOpps();
          }}
          className="gap-2"
        >
          <RefreshCw className="w-4 h-4" /> Retry
        </Button>
      </div>
    );
  }

  if (stages.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <div className="w-12 h-12 rounded-full bg-[hsl(var(--primary)/0.1)] flex items-center justify-center">
          <Kanban className="w-6 h-6 text-[var(--color-primary)]" />
        </div>
        <div className="text-center">
          <p className="text-sm font-semibold text-[var(--color-text)]">No pipeline stages</p>
          <p className="text-xs text-[var(--color-text-muted)] mt-1">
            Seed default stages to get started.
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={async () => {
            const { pipelineApi } = await import('@/lib/pipeline-api');
            await pipelineApi.seedDefaultStages();
            void refetchStages();
          }}
        >
          Create default stages
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 h-full">
      {/* Filter bar */}
      <PipelineFiltersBar
        filters={filters}
        onChange={setFilters}
        totalCount={totalCount}
        filteredCount={allOpportunities.length}
      />

      {/* Board — horizontal scroll */}
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div
          className="flex gap-4 overflow-x-auto pb-4 flex-1"
          style={{ scrollSnapType: 'x mandatory', scrollbarWidth: 'thin' }}
          role="region"
          aria-label="Pipeline Kanban board"
        >
          {stages
            .filter((s) => s.isActive)
            .sort((a, b) => a.position - b.position)
            .map((stage) => (
              <div key={stage.id} style={{ scrollSnapAlign: 'start' }}>
                <KanbanColumn
                  stage={stage}
                  opportunities={opportunitiesByStage[stage.id] ?? []}
                  onAddOpportunity={handleAddOpportunity}
                  onCardClick={setDrawerOpportunity}
                  onCardDelete={handleDeleteOpportunity}
                  isOver={overStageId === stage.id}
                />
              </div>
            ))}
        </div>

        {/* Drag overlay — rendered at root level so it floats above everything */}
        <DragOverlay dropAnimation={{ duration: 200, easing: 'cubic-bezier(0.18,0.67,0.6,1.22)' }}>
          {activeOpportunity ? (
            <div className="w-72 rotate-2 scale-105 shadow-[var(--shadow-xl)]">
              <OpportunityCard
                opportunity={activeOpportunity}
                onClick={() => {}}
                onDelete={() => {}}
                isDragging
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Detail drawer */}
      <OpportunityDrawer
        opportunity={drawerOpportunity}
        stages={stages}
        open={drawerOpportunity !== null}
        onClose={() => setDrawerOpportunity(null)}
        onEdit={handleEditOpportunity}
        onDelete={handleDeleteOpportunity}
      />

      {/* Create / Edit form */}
      <OpportunityForm
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingOpportunity(null);
        }}
        onSubmit={handleFormSubmit}
        stages={stages}
        defaultStageId={formDefaultStageId}
        initialValues={editingOpportunity ?? undefined}
        isSubmitting={isSubmitting}
      />
    </div>
  );
}
