/**
 * CRM integration and synchronization types shared between backend and frontend.
 */

/** Supported CRM providers */
export enum CrmProvider {
  HUBSPOT = 'HUBSPOT',
  SALESFORCE = 'SALESFORCE',
  ZOHO = 'ZOHO',
  DYNAMICS365 = 'DYNAMICS365',
  PIPEDRIVE = 'PIPEDRIVE',
  ODOO = 'ODOO',
}

/** Direction of CRM data synchronization */
export enum SyncDirection {
  INBOUND = 'INBOUND',
  OUTBOUND = 'OUTBOUND',
  BIDIRECTIONAL = 'BIDIRECTIONAL',
}

/** Status of a sync operation */
export enum SyncStatus {
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

/** CRM integration configuration for a tenant */
export interface CrmIntegration {
  id: string;
  tenantId: string;
  provider: CrmProvider;
  isEnabled: boolean;
  direction: SyncDirection;
  credentials: Record<string, string>;
  fieldMappings: CrmFieldMapping[];
  syncInterval?: number;
  lastSyncAt?: Date | string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

/** Mapping between Selligent fields and CRM fields */
export interface CrmFieldMapping {
  selligentField: string;
  crmField: string;
  direction?: SyncDirection;
  transform?: string;
}

/** Individual sync log entry */
export interface SyncLog {
  id: string;
  integrationId: string;
  tenantId: string;
  status: SyncStatus;
  direction: SyncDirection;
  recordsProcessed: number;
  recordsFailed: number;
  errorMessages: string[];
  startedAt: Date | string;
  completedAt?: Date | string;
}
