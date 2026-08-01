/**
 * Subscription plan tier definitions with feature flags.
 */
import { TenantPlan } from '../types/tenant.types';

export interface PlanFeatures {
  /** Maximum number of users allowed */
  maxUsers: number;
  /** Maximum number of prospects */
  maxProspects: number;
  /** Maximum monthly conversations */
  maxConversationsPerMonth: number;
  /** Maximum documents in knowledge base */
  maxKnowledgeBaseDocuments: number;
  /** Maximum storage in GB */
  maxStorageGb: number;
  /** Maximum CRM integrations */
  maxCrmIntegrations: number;
  /** Number of AI agent seats */
  aiAgentSeats: number;
  /** Feature toggles */
  features: {
    whatsappChannel: boolean;
    emailChannel: boolean;
    smsChannel: boolean;
    voiceChannel: boolean;
    facebookChannel: boolean;
    instagramChannel: boolean;
    crmSync: boolean;
    customAiModel: boolean;
    multiLanguage: boolean;
    advancedAnalytics: boolean;
    customDomain: boolean;
    apiAccess: boolean;
    webhooks: boolean;
    whiteLabel: boolean;
    ssoSaml: boolean;
    prioritySupport: boolean;
  };
}

export const PLAN_FEATURES: Record<TenantPlan, PlanFeatures> = {
  [TenantPlan.STARTER]: {
    maxUsers: 3,
    maxProspects: 500,
    maxConversationsPerMonth: 1000,
    maxKnowledgeBaseDocuments: 10,
    maxStorageGb: 1,
    maxCrmIntegrations: 0,
    aiAgentSeats: 1,
    features: {
      whatsappChannel: false,
      emailChannel: true,
      smsChannel: false,
      voiceChannel: false,
      facebookChannel: false,
      instagramChannel: false,
      crmSync: false,
      customAiModel: false,
      multiLanguage: false,
      advancedAnalytics: false,
      customDomain: false,
      apiAccess: false,
      webhooks: false,
      whiteLabel: false,
      ssoSaml: false,
      prioritySupport: false,
    },
  },
  [TenantPlan.PROFESSIONAL]: {
    maxUsers: 10,
    maxProspects: 5000,
    maxConversationsPerMonth: 10000,
    maxKnowledgeBaseDocuments: 100,
    maxStorageGb: 10,
    maxCrmIntegrations: 1,
    aiAgentSeats: 3,
    features: {
      whatsappChannel: true,
      emailChannel: true,
      smsChannel: true,
      voiceChannel: false,
      facebookChannel: true,
      instagramChannel: true,
      crmSync: true,
      customAiModel: false,
      multiLanguage: true,
      advancedAnalytics: false,
      customDomain: false,
      apiAccess: true,
      webhooks: true,
      whiteLabel: false,
      ssoSaml: false,
      prioritySupport: false,
    },
  },
  [TenantPlan.BUSINESS]: {
    maxUsers: 50,
    maxProspects: 50000,
    maxConversationsPerMonth: 100000,
    maxKnowledgeBaseDocuments: 1000,
    maxStorageGb: 100,
    maxCrmIntegrations: 3,
    aiAgentSeats: 10,
    features: {
      whatsappChannel: true,
      emailChannel: true,
      smsChannel: true,
      voiceChannel: true,
      facebookChannel: true,
      instagramChannel: true,
      crmSync: true,
      customAiModel: true,
      multiLanguage: true,
      advancedAnalytics: true,
      customDomain: true,
      apiAccess: true,
      webhooks: true,
      whiteLabel: false,
      ssoSaml: false,
      prioritySupport: true,
    },
  },
  [TenantPlan.ENTERPRISE]: {
    maxUsers: -1, // Unlimited
    maxProspects: -1,
    maxConversationsPerMonth: -1,
    maxKnowledgeBaseDocuments: -1,
    maxStorageGb: -1,
    maxCrmIntegrations: -1,
    aiAgentSeats: -1,
    features: {
      whatsappChannel: true,
      emailChannel: true,
      smsChannel: true,
      voiceChannel: true,
      facebookChannel: true,
      instagramChannel: true,
      crmSync: true,
      customAiModel: true,
      multiLanguage: true,
      advancedAnalytics: true,
      customDomain: true,
      apiAccess: true,
      webhooks: true,
      whiteLabel: true,
      ssoSaml: true,
      prioritySupport: true,
    },
  },
};

/** Checks if a specific feature is enabled for a given plan */
export function isPlanFeatureEnabled(
  plan: TenantPlan,
  feature: keyof PlanFeatures['features'],
): boolean {
  return PLAN_FEATURES[plan].features[feature];
}
