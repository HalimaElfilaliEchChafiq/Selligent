'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchProspects,
  fetchProspect,
  createProspect,
  updateProspect,
  deleteProspect,
  importCsv,
  assignProspect,
  addNote,
} from '../api';
import type { ListProspectsParams, CreateProspectDto, UpdateProspectDto } from '../types';

// ─── Query Keys ───────────────────────────────────────────────────────────────

export const prospectKeys = {
  all: ['prospects'] as const,
  lists: () => [...prospectKeys.all, 'list'] as const,
  list: (params: ListProspectsParams) => [...prospectKeys.lists(), params] as const,
  details: () => [...prospectKeys.all, 'detail'] as const,
  detail: (id: string) => [...prospectKeys.details(), id] as const,
};

// ─── Queries ──────────────────────────────────────────────────────────────────

export function useProspects(params: ListProspectsParams) {
  return useQuery({
    queryKey: prospectKeys.list(params),
    queryFn: () => fetchProspects(params),
    placeholderData: (prev) => prev, // keep previous data while fetching next page
    staleTime: 30_000,
  });
}

export function useProspect(id: string) {
  return useQuery({
    queryKey: prospectKeys.detail(id),
    queryFn: () => fetchProspect(id),
    enabled: !!id,
  });
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export function useCreateProspect() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: CreateProspectDto) => createProspect(dto),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: prospectKeys.lists() });
    },
  });
}

export function useUpdateProspect() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateProspectDto }) => updateProspect(id, dto),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: prospectKeys.lists() });
      void queryClient.invalidateQueries({
        queryKey: prospectKeys.detail(variables.id),
      });
    },
  });
}

export function useDeleteProspect() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteProspect(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: prospectKeys.lists() });
    },
  });
}

export function useImportCsv() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (file: File) => importCsv(file),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: prospectKeys.lists() });
    },
  });
}

export function useAssignProspect() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, assignedToId }: { id: string; assignedToId: string }) =>
      assignProspect(id, assignedToId),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: prospectKeys.lists() });
      void queryClient.invalidateQueries({
        queryKey: prospectKeys.detail(variables.id),
      });
    },
  });
}

export function useAddNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ prospectId, content }: { prospectId: string; content: string }) =>
      addNote(prospectId, content),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: prospectKeys.detail(variables.prospectId),
      });
    },
  });
}
