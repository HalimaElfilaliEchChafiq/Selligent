/**
 * Prospect types shared between backend and frontend.
 */

/** Channel through which a prospect entered the system */
export enum ProspectSource {
  WIDGET = 'WIDGET',
  WHATSAPP = 'WHATSAPP',
  EMAIL = 'EMAIL',
  PHONE = 'PHONE',
  MANUAL = 'MANUAL',
  API = 'API',
  FACEBOOK = 'FACEBOOK',
  INSTAGRAM = 'INSTAGRAM',
}

/** Prospect lifecycle status */
export enum ProspectStatus {
  NEW = 'NEW',
  CONTACTED = 'CONTACTED',
  QUALIFIED = 'QUALIFIED',
  CONVERTED = 'CONVERTED',
  LOST = 'LOST',
}

/** Additional metadata attached to a prospect */
export interface ProspectMetadata {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrerUrl?: string;
  userAgent?: string;
  ipAddress?: string;
  customFields?: Record<string, unknown>;
}

/** Prospect entity */
export interface Prospect {
  id: string;
  tenantId: string;
  name: string;
  company?: string;
  email?: string;
  phone?: string;
  country?: string;
  city?: string;
  language?: string;
  source: ProspectSource;
  aiScore?: number;
  status: ProspectStatus;
  assignedTo?: string;
  crmId?: string;
  crmProvider?: string;
  metadata: ProspectMetadata;
  createdAt: Date | string;
  updatedAt: Date | string;
}

/** Create prospect request */
export interface CreateProspectRequest {
  name: string;
  company?: string;
  email?: string;
  phone?: string;
  country?: string;
  city?: string;
  language?: string;
  source: ProspectSource;
  assignedTo?: string;
  metadata?: ProspectMetadata;
}

/** Update prospect request */
export type UpdateProspectRequest = Partial<
  Pick<
    Prospect,
    | 'name'
    | 'company'
    | 'email'
    | 'phone'
    | 'country'
    | 'city'
    | 'language'
    | 'status'
    | 'assignedTo'
  >
>;
