// ─── Prospect Types ───────────────────────────────────────────────────────────
// Frontend-only TypeScript types mirroring the backend Prospect entity.

export enum ProspectStatus {
  NEW = 'new',
  CONTACTED = 'contacted',
  QUALIFIED = 'qualified',
  CONVERTED = 'converted',
  LOST = 'lost',
}

export enum ProspectSource {
  WIDGET = 'widget',
  WHATSAPP = 'whatsapp',
  EMAIL = 'email',
  PHONE = 'phone',
  MANUAL = 'manual',
  API = 'api',
  FACEBOOK = 'facebook',
  INSTAGRAM = 'instagram',
  TELEGRAM = 'telegram',
}

export interface Prospect {
  id: string;
  tenantId: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  country: string | null;
  city: string | null;
  language: string | null;
  source: ProspectSource;
  aiScore: number | null;
  status: ProspectStatus;
  assignedToId: string | null;
  metadata: Record<string, unknown>;
  linkedinUrl: string | null;
  website: string | null;
  jobTitle: string | null;
  industry: string | null;
  companySize: string | null;
  annualRevenue: number | null;
  lastContactedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ProspectNote {
  id: string;
  prospectId: string;
  content: string;
  createdById: string;
  tenantId: string;
  createdAt: string;
  updatedAt: string;
}

export interface TimelineEvent {
  type: 'conversation' | 'quote' | 'appointment' | 'note' | 'activity';
  id: string;
  date: string;
  title: string;
  description?: string | null;
  metadata?: Record<string, unknown>;
}

export interface DuplicateMatch {
  prospectId: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  matchType: 'email' | 'phone' | 'fuzzy_name_company';
  confidence: number;
}

export interface CsvImportResult {
  imported: number;
  skipped: number;
  duplicates: Array<{ row: number; email?: string; reason: string }>;
  errors: Array<{ row: number; message: string }>;
  total: number;
}

// ─── API Response Types ───────────────────────────────────────────────────────

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  meta: PaginationMeta;
}

export interface ProspectWithTimeline {
  prospect: Prospect;
  timeline: TimelineEvent[];
}

export interface CreateProspectResponse {
  prospect: Prospect;
  duplicates: DuplicateMatch[];
}

// ─── Query Parameter Types ────────────────────────────────────────────────────

export interface ListProspectsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: ProspectStatus;
  source?: ProspectSource;
  assignedToId?: string;
  aiScoreMin?: number;
  aiScoreMax?: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

export interface CreateProspectDto {
  name: string;
  email?: string;
  phone?: string;
  company?: string;
  country?: string;
  city?: string;
  source?: ProspectSource;
  jobTitle?: string;
  industry?: string;
  companySize?: string;
  annualRevenue?: number;
  linkedinUrl?: string;
  website?: string;
  budgetConfirmed?: boolean;
  isDecisionMaker?: boolean;
  hasExpressedNeed?: boolean;
  timelineWithin3Months?: boolean;
  metadata?: Record<string, unknown>;
}

export interface UpdateProspectDto extends Partial<CreateProspectDto> {
  status?: ProspectStatus;
  language?: string;
}
