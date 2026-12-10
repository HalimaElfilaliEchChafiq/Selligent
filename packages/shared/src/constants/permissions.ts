/**
 * All permission strings organized by resource.
 *
 * Format: <resource>:<action>  (singular resource names)
 * Own-scoped variants: <resource>:<action>:own  — user can only act on records they own/are assigned to
 *
 * These constants are the single source of truth for RBAC across the monorepo.
 * The API's ROLE_PERMISSIONS map in jwt-payload.interface.ts is kept in sync with these values.
 */

export const Permissions = {
  // ─── Tenant ─────────────────────────────────────────────────────────────────
  TENANT_READ: 'tenant:read',
  TENANT_WRITE: 'tenant:write',
  TENANT_DELETE: 'tenant:delete',
  TENANT_SUSPEND: 'tenant:suspend',
  TENANT_MANAGE: 'tenant:manage', // SaaS Admin only — full lifecycle control

  // ─── User ────────────────────────────────────────────────────────────────────
  USER_READ: 'user:read',
  USER_WRITE: 'user:write',
  USER_DELETE: 'user:delete',
  USER_INVITE: 'user:invite',
  USER_MANAGE: 'user:manage', // Company Admin+ — role changes, deactivation

  // ─── Prospect ────────────────────────────────────────────────────────────────
  PROSPECT_READ: 'prospect:read', // read any prospect in the tenant
  PROSPECT_READ_OWN: 'prospect:read:own', // read only own/assigned prospects
  PROSPECT_WRITE: 'prospect:write', // create/edit any prospect
  PROSPECT_WRITE_OWN: 'prospect:write:own', // create/edit only own prospects
  PROSPECT_DELETE: 'prospect:delete',
  PROSPECT_EXPORT: 'prospect:export',
  PROSPECT_ASSIGN: 'prospect:assign',
  PROSPECT_IMPORT: 'prospect:import',

  // ─── Opportunity ─────────────────────────────────────────────────────────────
  OPPORTUNITY_READ: 'opportunity:read',
  OPPORTUNITY_READ_OWN: 'opportunity:read:own',
  OPPORTUNITY_WRITE: 'opportunity:write',
  OPPORTUNITY_WRITE_OWN: 'opportunity:write:own',
  OPPORTUNITY_DELETE: 'opportunity:delete',
  OPPORTUNITY_MANAGE: 'opportunity:manage', // pipeline stage changes, assignments

  // ─── Pipeline ────────────────────────────────────────────────────────────────
  PIPELINE_READ: 'pipeline:read',
  PIPELINE_WRITE: 'pipeline:write',
  PIPELINE_DELETE: 'pipeline:delete',
  PIPELINE_MANAGE: 'pipeline:manage',

  // ─── Task ────────────────────────────────────────────────────────────────────
  TASK_READ: 'task:read',
  TASK_READ_OWN: 'task:read:own',
  TASK_WRITE: 'task:write',
  TASK_WRITE_OWN: 'task:write:own',
  TASK_DELETE: 'task:delete',
  TASK_ASSIGN: 'task:assign',

  // ─── Activity ────────────────────────────────────────────────────────────────
  ACTIVITY_READ: 'activity:read',
  ACTIVITY_WRITE: 'activity:write',
  ACTIVITY_DELETE: 'activity:delete',

  // ─── Conversation ────────────────────────────────────────────────────────────
  CONVERSATION_READ: 'conversation:read',
  CONVERSATION_WRITE: 'conversation:write',
  CONVERSATION_DELETE: 'conversation:delete',
  CONVERSATION_ASSIGN: 'conversation:assign',
  CONVERSATION_CLOSE: 'conversation:close',
  CONVERSATION_TRANSFER: 'conversation:transfer',

  // ─── Calendar ────────────────────────────────────────────────────────────────
  CALENDAR_READ: 'calendar:read',
  CALENDAR_WRITE: 'calendar:write',
  CALENDAR_DELETE: 'calendar:delete',
  CALENDAR_MANAGE: 'calendar:manage', // manage other users' calendars

  // ─── Product ─────────────────────────────────────────────────────────────────
  PRODUCT_READ: 'product:read',
  PRODUCT_WRITE: 'product:write',
  PRODUCT_DELETE: 'product:delete',
  PRODUCT_MANAGE: 'product:manage', // catalog management

  // ─── Quote ───────────────────────────────────────────────────────────────────
  QUOTE_READ: 'quote:read',
  QUOTE_WRITE: 'quote:write',
  QUOTE_DELETE: 'quote:delete',
  QUOTE_SEND: 'quote:send',
  QUOTE_ACCEPT: 'quote:accept',

  // ─── Document ────────────────────────────────────────────────────────────────
  DOCUMENT_READ: 'document:read',
  DOCUMENT_WRITE: 'document:write',
  DOCUMENT_DELETE: 'document:delete',
  DOCUMENT_EXPORT: 'document:export',

  // ─── Analytics ───────────────────────────────────────────────────────────────
  ANALYTICS_READ: 'analytics:read',
  ANALYTICS_EXPORT: 'analytics:export',

  // ─── Settings ────────────────────────────────────────────────────────────────
  SETTINGS_READ: 'settings:read',
  SETTINGS_MANAGE: 'settings:manage',

  // ─── Billing ─────────────────────────────────────────────────────────────────
  BILLING_READ: 'billing:read',
  BILLING_MANAGE: 'billing:manage',

  // ─── Subscription (SaaS Admin only) ──────────────────────────────────────────
  SUBSCRIPTION_MANAGE: 'subscription:manage',

  // ─── CRM ─────────────────────────────────────────────────────────────────────
  CRM_READ: 'crm:read',
  CRM_WRITE: 'crm:write',
  CRM_MANAGE: 'crm:manage',
  CRM_SYNC: 'crm:sync',

  // ─── Integration ─────────────────────────────────────────────────────────────
  INTEGRATION_READ: 'integration:read',
  INTEGRATION_WRITE: 'integration:write',
  INTEGRATION_DELETE: 'integration:delete',
  INTEGRATION_MANAGE: 'integration:manage',

  // ─── Webhook ─────────────────────────────────────────────────────────────────
  WEBHOOK_READ: 'webhook:read',
  WEBHOOK_WRITE: 'webhook:write',
  WEBHOOK_DELETE: 'webhook:delete',

  // ─── API Key ─────────────────────────────────────────────────────────────────
  API_KEY_READ: 'api_key:read',
  API_KEY_WRITE: 'api_key:write',
  API_KEY_DELETE: 'api_key:delete',

  // ─── AI ──────────────────────────────────────────────────────────────────────
  AI_READ: 'ai:read',
  AI_MANAGE: 'ai:manage',
  AI_TRAIN: 'ai:train',

  // ─── Knowledge Base ──────────────────────────────────────────────────────────
  KNOWLEDGE_BASE_READ: 'knowledge_base:read',
  KNOWLEDGE_BASE_WRITE: 'knowledge_base:write',
  KNOWLEDGE_BASE_DELETE: 'knowledge_base:delete',

  // ─── Storage ─────────────────────────────────────────────────────────────────
  STORAGE_READ: 'storage:read',
  STORAGE_WRITE: 'storage:write',
  STORAGE_DELETE: 'storage:delete',

  // ─── Notification ────────────────────────────────────────────────────────────
  NOTIFICATION_READ: 'notification:read',
  NOTIFICATION_SEND: 'notification:send',
  NOTIFICATION_MANAGE: 'notification:manage',

  // ─── Widget ──────────────────────────────────────────────────────────────────
  WIDGET_CHAT: 'widget:chat',
  WIDGET_MANAGE: 'widget:manage',

  // ─── GDPR ────────────────────────────────────────────────────────────────────
  GDPR_EXPORT: 'gdpr:export',
  GDPR_ERASE: 'gdpr:erase',

  // ─── Voice AI ────────────────────────────────────────────────────────────────
  VOICE_READ: 'voice:read',
  VOICE_MANAGE: 'voice:manage',

  // ─── Admin (SaaS-level only) ──────────────────────────────────────────────────
  ADMIN_READ: 'admin:read',
  ADMIN_WRITE: 'admin:write',
  ADMIN_ACCESS: 'admin:access',
} as const;

/** All permission string values (union type) */
export type Permission = (typeof Permissions)[keyof typeof Permissions];

/** All permission values as an array (useful for seeding or tests) */
export const ALL_PERMISSIONS: Permission[] = Object.values(Permissions);
