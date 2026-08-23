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
  /** GDPR data retention configuration */
  gdpr?: {
    /** How many days to retain anonymised prospect records (default: 730 = 2 years) */
    retentionDays?: number;
    /** Contact email for DPA / data subject requests */
    dpoEmail?: string;
    /** Data Processing Agreement acceptance timestamp */
    dpaAcceptedAt?: string;
    /** DPA version accepted */
    dpaVersion?: string;
  };
  [key: string]: unknown;
}
