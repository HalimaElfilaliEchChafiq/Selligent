import { apiClient } from '@/lib/api-client';
import type {
  Prospect,
  ProspectNote,
  PaginatedResponse,
  ProspectWithTimeline,
  CreateProspectResponse,
  CsvImportResult,
  ListProspectsParams,
  CreateProspectDto,
  UpdateProspectDto,
} from './types';

const BASE = '/prospects';

// ─── List / Read ──────────────────────────────────────────────────────────────

export async function fetchProspects(
  params: ListProspectsParams,
): Promise<PaginatedResponse<Prospect>> {
  // Strip undefined values so they don't appear as query params
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== ''),
  );
  const { data } = await apiClient.get<PaginatedResponse<Prospect>>(BASE, {
    params: cleanParams,
  });
  return data;
}

export async function fetchProspect(id: string): Promise<ProspectWithTimeline> {
  const { data } = await apiClient.get<ProspectWithTimeline>(`${BASE}/${id}`);
  return data;
}

// ─── Create / Update / Delete ─────────────────────────────────────────────────

export async function createProspect(dto: CreateProspectDto): Promise<CreateProspectResponse> {
  const { data } = await apiClient.post<CreateProspectResponse>(BASE, dto);
  return data;
}

export async function updateProspect(id: string, dto: UpdateProspectDto): Promise<Prospect> {
  const { data } = await apiClient.patch<Prospect>(`${BASE}/${id}`, dto);
  return data;
}

export async function deleteProspect(id: string): Promise<void> {
  await apiClient.delete(`${BASE}/${id}`);
}

// ─── Assign ───────────────────────────────────────────────────────────────────

export async function assignProspect(id: string, assignedToId: string): Promise<Prospect> {
  const { data } = await apiClient.patch<Prospect>(`${BASE}/${id}/assign`, {
    assignedToId,
  });
  return data;
}

// ─── Notes ────────────────────────────────────────────────────────────────────

export async function addNote(prospectId: string, content: string): Promise<ProspectNote> {
  const { data } = await apiClient.post<ProspectNote>(`${BASE}/${prospectId}/notes`, { content });
  return data;
}

// ─── CSV Import / Export ──────────────────────────────────────────────────────

export async function importCsv(file: File): Promise<CsvImportResult> {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await apiClient.post<CsvImportResult>(`${BASE}/import`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function exportCsv(params: ListProspectsParams): Promise<void> {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== ''),
  );
  const response = await apiClient.get(`${BASE}/export`, {
    params: cleanParams,
    responseType: 'blob',
  });
  const url = URL.createObjectURL(response.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `prospects_${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Merge & Anonymize ────────────────────────────────────────────────────────

export async function mergeProspect(targetId: string, sourceProspectId: string): Promise<Prospect> {
  const { data } = await apiClient.post<Prospect>(`${BASE}/${targetId}/merge`, {
    sourceProspectId,
  });
  return data;
}

export async function anonymizeProspect(id: string): Promise<Prospect> {
  const { data } = await apiClient.delete<Prospect>(`${BASE}/${id}/anonymize`);
  return data;
}
