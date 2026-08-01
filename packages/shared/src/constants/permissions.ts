/**
 * All permission strings organized by resource.
 * Format: <resource>:<action>
 */

export const Permissions = {
  // ─── Tenant ─────────────────────────────────────────────────────────────
  TENANT_READ: 'tenant:read',
  TENANT_WRITE: 'tenant:write',
  TENANT_DELETE: 'tenant:delete',
  TENANT_SUSPEND: 'tenant:suspend',

  // ─── User ────────────────────────────────────────────────────────────────
  USER_READ: 'user:read',
  USER_WRITE: 'user:write',
  USER_DELETE: 'user:delete',
  USER_INVITE: 'user:invite',

  // ─── Prospect ────────────────────────────────────────────────────────────
  PROSPECT_READ: 'prospect:read',
  PROSPECT_WRITE: 'prospect:write',
  PROSPECT_DELETE: 'prospect:delete',
  PROSPECT_EXPORT: 'prospect:export',
  PROSPECT_ASSIGN: 'prospect:assign',

  // ─── Conversation ────────────────────────────────────────────────────────
  CONVERSATION_READ: 'conversation:read',
  CONVERSATION_WRITE: 'conversation:write',
  CONVERSATION_DELETE: 'conversation:delete',
  CONVERSATION_ASSIGN: 'conversation:assign',
  CONVERSATION_CLOSE: 'conversation:close',
  CONVERSATION_TRANSFER: 'conversation:transfer',

  // ─── Product ─────────────────────────────────────────────────────────────
  PRODUCT_READ: 'product:read',
  PRODUCT_WRITE: 'product:write',
  PRODUCT_DELETE: 'product:delete',

  // ─── Quote ───────────────────────────────────────────────────────────────
  QUOTE_READ: 'quote:read',
  QUOTE_WRITE: 'quote:write',
  QUOTE_DELETE: 'quote:delete',
  QUOTE_SEND: 'quote:send',
  QUOTE_ACCEPT: 'quote:accept',

  // ─── Analytics ───────────────────────────────────────────────────────────
  ANALYTICS_READ: 'analytics:read',
  ANALYTICS_EXPORT: 'analytics:export',

  // ─── Settings ────────────────────────────────────────────────────────────
  SETTINGS_MANAGE: 'settings:manage',
  BILLING_MANAGE: 'billing:manage',

  // ─── CRM ─────────────────────────────────────────────────────────────────
  CRM_MANAGE: 'crm:manage',
  CRM_SYNC: 'crm:sync',

  // ─── AI ──────────────────────────────────────────────────────────────────
  AI_MANAGE: 'ai:manage',
  AI_TRAIN: 'ai:train',

  // ─── Knowledge Base ──────────────────────────────────────────────────────
  KNOWLEDGE_BASE_READ: 'knowledge_base:read',
  KNOWLEDGE_BASE_WRITE: 'knowledge_base:write',
  KNOWLEDGE_BASE_DELETE: 'knowledge_base:delete',

  // ─── Storage ─────────────────────────────────────────────────────────────
  STORAGE_READ: 'storage:read',
  STORAGE_WRITE: 'storage:write',
  STORAGE_DELETE: 'storage:delete',

  // ─── Notifications ───────────────────────────────────────────────────────
  NOTIFICATION_READ: 'notification:read',
  NOTIFICATION_SEND: 'notification:send',

  // ─── Admin (SaaS-level only) ──────────────────────────────────────────────
  ADMIN_ACCESS: 'admin:access',

  // ─── Widget ──────────────────────────────────────────────────────────────
  WIDGET_CHAT: 'widget:chat',
} as const;

/** All permission string values */
export type Permission = (typeof Permissions)[keyof typeof Permissions];

/** All permission values as an array */
export const ALL_PERMISSIONS = Object.values(Permissions);
