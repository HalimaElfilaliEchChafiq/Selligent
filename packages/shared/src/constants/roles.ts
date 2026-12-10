/**
 * Role constants and default permission sets for each user role.
 *
 * ROLE_DEFAULT_PERMISSIONS is the authoritative mapping used to:
 *  - Populate the `permissions` claim in access JWTs (API side mirrors this)
 *  - Drive PermissionsGuard checks at runtime
 *  - Seed the frontend with what each role can do
 *
 * Principle of least privilege:
 *  - SaaS Admin:    Cross-tenant, global platform access
 *  - Company Admin: Full access WITHIN their tenant; no global admin ops
 *  - Commercial:    Own-scoped records only; no user/settings management
 */
import { UserRole } from '../types/user.types';
import { Permissions } from './permissions';

/** All role values as an array (useful for validation) */
export const ALL_ROLES = Object.values(UserRole);

/** Hierarchy weight — higher = more authoritative */
export const ROLE_HIERARCHY: Record<UserRole, number> = {
  [UserRole.SAAS_ADMIN]: 100,
  [UserRole.COMPANY_ADMIN]: 50,
  [UserRole.COMMERCIAL]: 10,
};

/**
 * Comprehensive role-to-permissions mapping.
 * Permission strings use singular resource names: e.g. 'user:read', not 'users:read'.
 */
export const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, string[]> = {
  // ─────────────────────────────────────────────────────────────────────────
  // SaaS Admin — global platform operator; all permissions with no restrictions
  // ─────────────────────────────────────────────────────────────────────────
  [UserRole.SAAS_ADMIN]: [
    // Tenant management
    Permissions.TENANT_READ,
    Permissions.TENANT_WRITE,
    Permissions.TENANT_DELETE,
    Permissions.TENANT_SUSPEND,
    Permissions.TENANT_MANAGE,

    // User management
    Permissions.USER_READ,
    Permissions.USER_WRITE,
    Permissions.USER_DELETE,
    Permissions.USER_INVITE,
    Permissions.USER_MANAGE,

    // Prospects (unrestricted)
    Permissions.PROSPECT_READ,
    Permissions.PROSPECT_WRITE,
    Permissions.PROSPECT_DELETE,
    Permissions.PROSPECT_EXPORT,
    Permissions.PROSPECT_ASSIGN,
    Permissions.PROSPECT_IMPORT,

    // Opportunities
    Permissions.OPPORTUNITY_READ,
    Permissions.OPPORTUNITY_WRITE,
    Permissions.OPPORTUNITY_DELETE,
    Permissions.OPPORTUNITY_MANAGE,

    // Pipeline
    Permissions.PIPELINE_READ,
    Permissions.PIPELINE_WRITE,
    Permissions.PIPELINE_DELETE,
    Permissions.PIPELINE_MANAGE,

    // Tasks
    Permissions.TASK_READ,
    Permissions.TASK_WRITE,
    Permissions.TASK_DELETE,
    Permissions.TASK_ASSIGN,

    // Activities
    Permissions.ACTIVITY_READ,
    Permissions.ACTIVITY_WRITE,
    Permissions.ACTIVITY_DELETE,

    // Conversations
    Permissions.CONVERSATION_READ,
    Permissions.CONVERSATION_WRITE,
    Permissions.CONVERSATION_DELETE,
    Permissions.CONVERSATION_ASSIGN,
    Permissions.CONVERSATION_CLOSE,
    Permissions.CONVERSATION_TRANSFER,

    // Calendar
    Permissions.CALENDAR_READ,
    Permissions.CALENDAR_WRITE,
    Permissions.CALENDAR_DELETE,
    Permissions.CALENDAR_MANAGE,

    // Products
    Permissions.PRODUCT_READ,
    Permissions.PRODUCT_WRITE,
    Permissions.PRODUCT_DELETE,
    Permissions.PRODUCT_MANAGE,

    // Quotes
    Permissions.QUOTE_READ,
    Permissions.QUOTE_WRITE,
    Permissions.QUOTE_DELETE,
    Permissions.QUOTE_SEND,
    Permissions.QUOTE_ACCEPT,

    // Documents
    Permissions.DOCUMENT_READ,
    Permissions.DOCUMENT_WRITE,
    Permissions.DOCUMENT_DELETE,
    Permissions.DOCUMENT_EXPORT,

    // Analytics
    Permissions.ANALYTICS_READ,
    Permissions.ANALYTICS_EXPORT,

    // Settings & billing
    Permissions.SETTINGS_READ,
    Permissions.SETTINGS_MANAGE,
    Permissions.BILLING_READ,
    Permissions.BILLING_MANAGE,
    Permissions.SUBSCRIPTION_MANAGE,

    // CRM
    Permissions.CRM_READ,
    Permissions.CRM_WRITE,
    Permissions.CRM_MANAGE,
    Permissions.CRM_SYNC,

    // Integrations / webhooks / API keys
    Permissions.INTEGRATION_READ,
    Permissions.INTEGRATION_WRITE,
    Permissions.INTEGRATION_DELETE,
    Permissions.INTEGRATION_MANAGE,
    Permissions.WEBHOOK_READ,
    Permissions.WEBHOOK_WRITE,
    Permissions.WEBHOOK_DELETE,
    Permissions.API_KEY_READ,
    Permissions.API_KEY_WRITE,
    Permissions.API_KEY_DELETE,

    // AI
    Permissions.AI_READ,
    Permissions.AI_MANAGE,
    Permissions.AI_TRAIN,

    // Knowledge Base
    Permissions.KNOWLEDGE_BASE_READ,
    Permissions.KNOWLEDGE_BASE_WRITE,
    Permissions.KNOWLEDGE_BASE_DELETE,

    // Storage
    Permissions.STORAGE_READ,
    Permissions.STORAGE_WRITE,
    Permissions.STORAGE_DELETE,

    // Notifications
    Permissions.NOTIFICATION_READ,
    Permissions.NOTIFICATION_SEND,
    Permissions.NOTIFICATION_MANAGE,
    Permissions.GDPR_EXPORT,
    Permissions.GDPR_ERASE,
    Permissions.VOICE_READ,
    Permissions.VOICE_MANAGE,

    // Widget
    Permissions.WIDGET_CHAT,
    Permissions.WIDGET_MANAGE,

    // Admin (SaaS-level portal)
    Permissions.ADMIN_READ,
    Permissions.ADMIN_WRITE,
    Permissions.ADMIN_ACCESS,
  ],

  // ─────────────────────────────────────────────────────────────────────────
  // Company Admin — full access within THEIR tenant; no SaaS-level ops
  // ─────────────────────────────────────────────────────────────────────────
  [UserRole.COMPANY_ADMIN]: [
    // User management (within tenant)
    Permissions.USER_READ,
    Permissions.USER_WRITE,
    Permissions.USER_DELETE,
    Permissions.USER_INVITE,
    Permissions.USER_MANAGE,

    // Prospects (unrestricted within tenant)
    Permissions.PROSPECT_READ,
    Permissions.PROSPECT_WRITE,
    Permissions.PROSPECT_DELETE,
    Permissions.PROSPECT_EXPORT,
    Permissions.PROSPECT_ASSIGN,
    Permissions.PROSPECT_IMPORT,

    // Opportunities
    Permissions.OPPORTUNITY_READ,
    Permissions.OPPORTUNITY_WRITE,
    Permissions.OPPORTUNITY_DELETE,
    Permissions.OPPORTUNITY_MANAGE,

    // Pipeline
    Permissions.PIPELINE_READ,
    Permissions.PIPELINE_WRITE,
    Permissions.PIPELINE_DELETE,
    Permissions.PIPELINE_MANAGE,

    // Tasks
    Permissions.TASK_READ,
    Permissions.TASK_WRITE,
    Permissions.TASK_DELETE,
    Permissions.TASK_ASSIGN,

    // Activities
    Permissions.ACTIVITY_READ,
    Permissions.ACTIVITY_WRITE,
    Permissions.ACTIVITY_DELETE,

    // Conversations
    Permissions.CONVERSATION_READ,
    Permissions.CONVERSATION_WRITE,
    Permissions.CONVERSATION_DELETE,
    Permissions.CONVERSATION_ASSIGN,
    Permissions.CONVERSATION_CLOSE,
    Permissions.CONVERSATION_TRANSFER,

    // Calendar
    Permissions.CALENDAR_READ,
    Permissions.CALENDAR_WRITE,
    Permissions.CALENDAR_DELETE,
    Permissions.CALENDAR_MANAGE,

    // Products
    Permissions.PRODUCT_READ,
    Permissions.PRODUCT_WRITE,
    Permissions.PRODUCT_DELETE,
    Permissions.PRODUCT_MANAGE,

    // Quotes
    Permissions.QUOTE_READ,
    Permissions.QUOTE_WRITE,
    Permissions.QUOTE_DELETE,
    Permissions.QUOTE_SEND,
    Permissions.QUOTE_ACCEPT,

    // Documents
    Permissions.DOCUMENT_READ,
    Permissions.DOCUMENT_WRITE,
    Permissions.DOCUMENT_DELETE,
    Permissions.DOCUMENT_EXPORT,

    // Analytics
    Permissions.ANALYTICS_READ,
    Permissions.ANALYTICS_EXPORT,

    // Settings & billing (tenant-scoped)
    Permissions.SETTINGS_READ,
    Permissions.SETTINGS_MANAGE,
    Permissions.BILLING_READ,
    Permissions.BILLING_MANAGE,

    // CRM
    Permissions.CRM_READ,
    Permissions.CRM_WRITE,
    Permissions.CRM_MANAGE,
    Permissions.CRM_SYNC,

    // Integrations / webhooks / API keys (tenant-scoped)
    Permissions.INTEGRATION_READ,
    Permissions.INTEGRATION_WRITE,
    Permissions.INTEGRATION_DELETE,
    Permissions.INTEGRATION_MANAGE,
    Permissions.WEBHOOK_READ,
    Permissions.WEBHOOK_WRITE,
    Permissions.WEBHOOK_DELETE,
    Permissions.API_KEY_READ,
    Permissions.API_KEY_WRITE,
    Permissions.API_KEY_DELETE,

    // AI
    Permissions.AI_READ,
    Permissions.AI_MANAGE,
    Permissions.AI_TRAIN,

    // Knowledge Base
    Permissions.KNOWLEDGE_BASE_READ,
    Permissions.KNOWLEDGE_BASE_WRITE,
    Permissions.KNOWLEDGE_BASE_DELETE,

    // Storage
    Permissions.STORAGE_READ,
    Permissions.STORAGE_WRITE,
    Permissions.STORAGE_DELETE,

    // Notifications
    Permissions.NOTIFICATION_READ,
    Permissions.NOTIFICATION_SEND,
    Permissions.NOTIFICATION_MANAGE,
    Permissions.GDPR_EXPORT,
    Permissions.GDPR_ERASE,
    Permissions.VOICE_READ,
    Permissions.VOICE_MANAGE,

    // Widget
    Permissions.WIDGET_CHAT,
    Permissions.WIDGET_MANAGE,
    // NOTE: no admin:*, no subscription:manage, no tenant:manage
  ],

  // ─────────────────────────────────────────────────────────────────────────
  // Commercial — scoped to own/assigned records; no user or settings management
  // ─────────────────────────────────────────────────────────────────────────
  [UserRole.COMMERCIAL]: [
    // Prospects — own-scoped only
    Permissions.PROSPECT_READ_OWN,
    Permissions.PROSPECT_WRITE_OWN,

    // Opportunities — own-scoped only
    Permissions.OPPORTUNITY_READ_OWN,
    Permissions.OPPORTUNITY_WRITE_OWN,

    // Pipeline (read only — to see the board's stages)
    Permissions.PIPELINE_READ,

    // Tasks — own-scoped only
    Permissions.TASK_READ_OWN,
    Permissions.TASK_WRITE_OWN,

    // Activities (log calls, meetings, etc.)
    Permissions.ACTIVITY_READ,
    Permissions.ACTIVITY_WRITE,

    // Conversations (all — assigned to self)
    Permissions.CONVERSATION_READ,
    Permissions.CONVERSATION_WRITE,
    Permissions.CONVERSATION_CLOSE,

    // Calendar
    Permissions.CALENDAR_READ,
    Permissions.CALENDAR_WRITE,

    // Products (read only — for quoting)
    Permissions.PRODUCT_READ,

    // Quotes
    Permissions.QUOTE_READ,
    Permissions.QUOTE_WRITE,
    Permissions.QUOTE_SEND,

    // Documents (read own)
    Permissions.DOCUMENT_READ,

    // Analytics (personal dashboard only)
    Permissions.ANALYTICS_READ,

    // Knowledge Base (read only)
    Permissions.KNOWLEDGE_BASE_READ,

    // Notifications (own)
    Permissions.NOTIFICATION_READ,

    // Widget chat
    Permissions.WIDGET_CHAT,

    // NOTE: no user:*, no settings:*, no billing:*, no admin:*
    // NOTE: no pipeline:manage, no prospect:assign, no conversation:assign
  ],
};
