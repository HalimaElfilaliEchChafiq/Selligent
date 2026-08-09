'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  pipelineApi,
  type ListOpportunitiesParams,
  type CreateOpportunityPayload,
  type UpdateOpportunityPayload,
} from '@/lib/pipeline-api';

// ─── Query keys ───────────────────────────────────────────────────────────────
export const pipelineKeys = {
  all: ['pipeline'] as const,
  stages: () => [...pipelineKeys.all, 'stages'] as const,
  opportunities: (params?: ListOpportunitiesParams) =>
    [...pipelineKeys.all, 'opportunities', params] as const,
  opportunity: (id: string) => [...pipelineKeys.all, 'opportunity', id] as const,
};

// ─── Hooks ────────────────────────────────────────────────────────────────────

export function usePipelineStages() {
  return useQuery({
    queryKey: pipelineKeys.stages(),
    queryFn: () => pipelineApi.getStages(),
    staleTime: 5 * 60 * 1000, // 5 min — stages change rarely
  });
}

export function useOpportunities(params?: ListOpportunitiesParams) {
  return useQuery({
    queryKey: pipelineKeys.opportunities(params),
    queryFn: () => pipelineApi.listOpportunities(params),
    staleTime: 30 * 1000, // 30s
  });
}

export function useOpportunity(id: string) {
  return useQuery({
    queryKey: pipelineKeys.opportunity(id),
    queryFn: () => pipelineApi.getOpportunity(id),
    enabled: Boolean(id),
  });
}

export function useCreateOpportunity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateOpportunityPayload) => pipelineApi.createOpportunity(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pipelineKeys.all });
    },
  });
}

export function useUpdateOpportunity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateOpportunityPayload }) =>
      pipelineApi.updateOpportunity(id, payload),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: pipelineKeys.opportunity(id) });
      void queryClient.invalidateQueries({ queryKey: pipelineKeys.opportunities() });
    },
  });
}

export function useMoveStage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, stageId }: { id: string; stageId: string }) =>
      pipelineApi.moveStage(id, stageId),
    // onSuccess is handled in the component for optimistic rollback
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pipelineKeys.opportunities() });
    },
  });
}

export function useDeleteOpportunity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => pipelineApi.deleteOpportunity(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pipelineKeys.all });
    },
  });
}
