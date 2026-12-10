/**
 * Pipeline API — typed wrappers around the CRM REST endpoints.
 * Used by React Query hooks in the pipeline board.
 */
import { apiClient } from '@/lib/api-client';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PipelineStage {
  id: string;
  name: string;
  position: number;
  color: string | null;
  probability: number;
  isWon: boolean;
  isLost: boolean;
  isActive: boolean;
}

export interface OpportunityProspect {
  id: string;
  firstName: string;
  lastName: string;
  company: string | null;
  email: string;
}

export interface OpportunityUser {
  id: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

export type OpportunityStatus = 'open' | 'won' | 'lost' | 'on_hold';

export interface Opportunity {
  id: string;
  tenantId: string;
  stageId: string;
  prospectId: string;
  assignedToId: string | null;
  title: string;
  value: number | null;
  currency: string;
  status: OpportunityStatus;
  closeDate: string | null;
  probability: number | null;
  description: string | null;
  lostReason: string | null;
  wonAt: string | null;
  lostAt: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  stage: PipelineStage;
  prospect: OpportunityProspect;
  assignedTo: OpportunityUser | null;
}

export interface PaginatedOpportunities {
  data: Opportunity[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface ListOpportunitiesParams {
  page?: number;
  pageSize?: number;
  status?: OpportunityStatus;
  assignedToId?: string;
  minValue?: number;
  maxValue?: number;
  closeDateFrom?: string;
  closeDateTo?: string;
}

export interface CreateOpportunityPayload {
  title: string;
  prospectId: string;
  stageId: string;
  value?: number;
  currency?: string;
  probability?: number;
  closeDate?: string;
  description?: string;
  assignedToId?: string;
}

export interface UpdateOpportunityPayload {
  title?: string;
  value?: number;
  currency?: string;
  probability?: number;
  closeDate?: string | null;
  description?: string;
  assignedToId?: string | null;
  status?: OpportunityStatus;
  lostReason?: string;
}

// ─── API functions ────────────────────────────────────────────────────────────

export const pipelineApi = {
  /** Fetch all pipeline stages for the current tenant */
  getStages: async (): Promise<PipelineStage[]> => {
    const { data } = await apiClient.get<PipelineStage[]>('/pipeline/stages');
    return data;
  },

  /** List opportunities, optionally filtered */
  listOpportunities: async (
    params: ListOpportunitiesParams = {},
  ): Promise<PaginatedOpportunities> => {
    const { data } = await apiClient.get<PaginatedOpportunities>('/opportunities', {
      params: { pageSize: 100, status: 'open', ...params }, // 100 = API maximum
    });
    return data;
  },

  /** Get single opportunity */
  getOpportunity: async (id: string): Promise<Opportunity> => {
    const { data } = await apiClient.get<Opportunity>(`/opportunities/${id}`);
    return data;
  },

  /** Create new opportunity */
  createOpportunity: async (payload: CreateOpportunityPayload): Promise<Opportunity> => {
    const { data } = await apiClient.post<Opportunity>('/opportunities', payload);
    return data;
  },

  /** Update opportunity fields */
  updateOpportunity: async (
    id: string,
    payload: UpdateOpportunityPayload,
  ): Promise<Opportunity> => {
    const { data } = await apiClient.patch<Opportunity>(`/opportunities/${id}`, payload);
    return data;
  },

  /** Move opportunity to a new stage */
  moveStage: async (id: string, stageId: string): Promise<Opportunity> => {
    const { data } = await apiClient.patch<Opportunity>(`/opportunities/${id}/stage`, { stageId });
    return data;
  },

  /** Soft-delete opportunity */
  deleteOpportunity: async (id: string): Promise<void> => {
    await apiClient.delete(`/opportunities/${id}`);
  },

  /** Seed default pipeline stages */
  seedDefaultStages: async (): Promise<void> => {
    await apiClient.post('/pipeline/stages/seed-defaults');
  },
};
