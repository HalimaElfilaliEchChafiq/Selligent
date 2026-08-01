/**
 * Tenant types shared between backend and frontend.
 */

/** Tenant lifecycle status */
export enum TenantStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  DELETED = 'DELETED',
}

/** Tenant plan tiers */
export enum TenantPlan {
  STARTER = 'STARTER',
  PROFESSIONAL = 'PROFESSIONAL',
  BUSINESS = 'BUSINESS',
  ENTERPRISE = 'ENTERPRISE',
}

/** Branding settings nested in TenantSettings */
export interface TenantBrandingSettings {
  primaryColor?: string;
  secondaryColor?: string;
  logoUrl?: string;
  faviconUrl?: string;
  fontFamily?: string;
}

/** AI configuration nested in TenantSettings */
export interface TenantAiSettings {
  provider?: 'openai' | 'anthropic' | 'google' | 'mistral';
  model?: string;
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
}

/** Notification preferences nested in TenantSettings */
export interface TenantNotificationSettings {
  emailEnabled?: boolean;
  smsEnabled?: boolean;
  whatsappEnabled?: boolean;
  alertEmails?: string[];
}

/** Full tenant JSONB settings structure */
export interface TenantSettings {
  branding?: TenantBrandingSettings;
  ai?: TenantAiSettings;
  notifications?: TenantNotificationSettings;
  features?: Record<string, boolean>;
  integrations?: Record<string, Record<string, unknown>>;
}

/** Tenant entity */
export interface Tenant {
  id: string;
  name: string;
  slug: string;
  domain?: string;
  logoUrl?: string;
  planId: TenantPlan;
  status: TenantStatus;
  settings: TenantSettings;
  timezone: string;
  defaultLanguage: string;
  defaultCurrency: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

/** Tenant creation request */
export interface CreateTenantRequest {
  name: string;
  slug: string;
  domain?: string;
  planId: TenantPlan;
  timezone?: string;
  defaultLanguage?: string;
  defaultCurrency?: string;
}

/** Tenant update request */
export type UpdateTenantRequest = Partial<
  Pick<
    Tenant,
    'name' | 'domain' | 'logoUrl' | 'settings' | 'timezone' | 'defaultLanguage' | 'defaultCurrency'
  >
>;
