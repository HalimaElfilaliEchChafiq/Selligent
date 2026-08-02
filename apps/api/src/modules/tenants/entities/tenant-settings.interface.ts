/**
 * JSONB schema interface for tenant settings stored in the tenants.settings column.
 */
export interface TenantSettings {
  aiModel?: string;
  aiTemperature?: number;
  maxConversationsPerDay?: number;
  allowedChannels?: string[];
  branding?: {
    primaryColor?: string;
    secondaryColor?: string;
    logoUrl?: string;
    faviconUrl?: string;
  };
  notifications?: {
    emailEnabled?: boolean;
    smsEnabled?: boolean;
    pushEnabled?: boolean;
  };
  security?: {
    mfaRequired?: boolean;
    sessionTimeoutMinutes?: number;
    allowedIpRanges?: string[];
  };
  integrations?: {
    crmProvider?: string;
    calendarProvider?: string;
    emailProvider?: string;
  };
  features?: {
    knowledgeBase?: boolean;
    voiceAi?: boolean;
    whatsappAi?: boolean;
    emailAi?: boolean;
    crmSync?: boolean;
    analytics?: boolean;
  };
  [key: string]: unknown;
}
