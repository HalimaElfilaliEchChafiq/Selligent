/**
 * JWT payload shape embedded inside access tokens.
 * Contains identity claims used for authorization throughout the API.
 */
export interface JwtPayload {
  /** User UUID (subject claim). */
  sub: string;
  /** Tenant UUID the user belongs to. */
  tenantId: string;
  /** User role (e.g. company_admin, commercial). */
  role: string;
  /** Derived permission strings, e.g. ['user:read', 'prospect:write']. */
  permissions: string[];
  /** Issued-at timestamp (seconds). */
  iat?: number;
  /** Expiry timestamp (seconds). */
  exp?: number;
}

/**
 * Shape returned from the JWT refresh strategy validate().
 * Extends JwtPayload with the raw refresh token extracted from the cookie,
 * so the controller can pass it to refreshTokens().
 */
export interface JwtRefreshPayload extends JwtPayload {
  /** The raw opaque refresh token string read from the httpOnly cookie. */
  refreshToken: string;
}

/**
 * Token pair returned after successful register / login / refresh.
 */
export interface AuthTokens {
  /** Short-lived JWT access token (15 minutes). */
  accessToken: string;
  /** Opaque refresh token (7 days) — also delivered via httpOnly cookie. */
  refreshToken: string;
  /** Access token TTL in seconds (900 = 15 min). */
  expiresIn: number;
}

/**
 * Sanitised user profile returned alongside tokens.
 * Excludes sensitive fields such as passwordHash and mfaSecret.
 */
export interface UserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  tenantId: string;
  status: string;
  mfaEnabled: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}

/**
 * Static role-to-permissions mapping.
 *
 * Permission strings use SINGULAR resource names: 'user:read' (not 'users:read').
 * Own-scoped variants: 'prospect:read:own' — user can only access records they own.
 *
 * This map is the runtime source of truth within the API. It mirrors
 * packages/shared/src/constants/roles.ts ROLE_DEFAULT_PERMISSIONS.
 * Keep both in sync when adding new permissions.
 */
export const ROLE_PERMISSIONS: Record<string, string[]> = {
  // ─────────────────────────────────────────────────────────────────────────
  // SaaS Admin — global platform operator; unrestricted access
  // ─────────────────────────────────────────────────────────────────────────
  saas_admin: [
    // Tenant management
    'tenant:read',
    'tenant:write',
    'tenant:delete',
    'tenant:suspend',
    'tenant:manage',

    // User management
    'user:read',
    'user:write',
    'user:delete',
    'user:invite',
    'user:manage',

    // Prospects (unrestricted)
    'prospect:read',
    'prospect:write',
    'prospect:delete',
    'prospect:export',
    'prospect:assign',
    'prospect:import',

    // Opportunities
    'opportunity:read',
    'opportunity:write',
    'opportunity:delete',
    'opportunity:manage',

    // Pipeline
    'pipeline:read',
    'pipeline:write',
    'pipeline:delete',
    'pipeline:manage',

    // Tasks
    'task:read',
    'task:write',
    'task:delete',
    'task:assign',

    // Activities
    'activity:read',
    'activity:write',
    'activity:delete',

    // Conversations
    'conversation:read',
    'conversation:write',
    'conversation:delete',
    'conversation:assign',
    'conversation:close',
    'conversation:transfer',

    // Calendar
    'calendar:read',
    'calendar:write',
    'calendar:delete',
    'calendar:manage',

    // Products
    'product:read',
    'product:write',
    'product:delete',
    'product:manage',

    // Quotes
    'quote:read',
    'quote:write',
    'quote:delete',
    'quote:send',
    'quote:accept',

    // Documents
    'document:read',
    'document:write',
    'document:delete',
    'document:export',

    // Analytics
    'analytics:read',
    'analytics:export',

    // Settings & billing
    'settings:read',
    'settings:manage',
    'billing:read',
    'billing:manage',
    'subscription:manage',

    // CRM
    'crm:read',
    'crm:write',
    'crm:manage',
    'crm:sync',

    // Integrations / webhooks / API keys
    'integration:read',
    'integration:write',
    'integration:delete',
    'integration:manage',
    'webhook:read',
    'webhook:write',
    'webhook:delete',
    'api_key:read',
    'api_key:write',
    'api_key:delete',

    // AI
    'ai:read',
    'ai:manage',
    'ai:train',

    // Knowledge Base
    'knowledge_base:read',
    'knowledge_base:write',
    'knowledge_base:delete',

    // Storage
    'storage:read',
    'storage:write',
    'storage:delete',

    // Notifications
    'notification:read',
    'notification:send',
    'notification:manage',

    // GDPR (data subject rights)
    'gdpr:export',
    'gdpr:erase',

    // Voice AI
    'voice:read',
    'voice:manage',

    // Widget
    'widget:chat',
    'widget:manage',

    // Admin portal (SaaS-level)
    'admin:read',
    'admin:write',
    'admin:access',
  ],

  // ─────────────────────────────────────────────────────────────────────────
  // Company Admin — full access within THEIR tenant; no SaaS-level ops
  // ─────────────────────────────────────────────────────────────────────────
  company_admin: [
    // User management (within tenant)
    'user:read',
    'user:write',
    'user:delete',
    'user:invite',
    'user:manage',

    // Prospects (unrestricted within tenant)
    'prospect:read',
    'prospect:write',
    'prospect:delete',
    'prospect:export',
    'prospect:assign',
    'prospect:import',

    // Opportunities
    'opportunity:read',
    'opportunity:write',
    'opportunity:delete',
    'opportunity:manage',

    // Pipeline
    'pipeline:read',
    'pipeline:write',
    'pipeline:delete',
    'pipeline:manage',

    // Tasks
    'task:read',
    'task:write',
    'task:delete',
    'task:assign',

    // Activities
    'activity:read',
    'activity:write',
    'activity:delete',

    // Conversations
    'conversation:read',
    'conversation:write',
    'conversation:delete',
    'conversation:assign',
    'conversation:close',
    'conversation:transfer',

    // Calendar
    'calendar:read',
    'calendar:write',
    'calendar:delete',
    'calendar:manage',

    // Products
    'product:read',
    'product:write',
    'product:delete',
    'product:manage',

    // Quotes
    'quote:read',
    'quote:write',
    'quote:delete',
    'quote:send',
    'quote:accept',

    // Documents
    'document:read',
    'document:write',
    'document:delete',
    'document:export',

    // Analytics
    'analytics:read',
    'analytics:export',

    // Settings & billing (tenant-scoped)
    'settings:read',
    'settings:manage',
    'billing:read',
    'billing:manage',

    // CRM
    'crm:read',
    'crm:write',
    'crm:manage',
    'crm:sync',

    // Integrations / webhooks / API keys (tenant-scoped)
    'integration:read',
    'integration:write',
    'integration:delete',
    'integration:manage',
    'webhook:read',
    'webhook:write',
    'webhook:delete',
    'api_key:read',
    'api_key:write',
    'api_key:delete',

    // AI
    'ai:read',
    'ai:manage',
    'ai:train',

    // Knowledge Base
    'knowledge_base:read',
    'knowledge_base:write',
    'knowledge_base:delete',

    // Storage
    'storage:read',
    'storage:write',
    'storage:delete',

    // Notifications
    'notification:read',
    'notification:send',
    'notification:manage',

    // GDPR (data subject rights)
    'gdpr:export',
    'gdpr:erase',

    // Voice AI
    'voice:read',
    'voice:manage',

    // Widget
    'widget:chat',
    'widget:manage',

    // NOTE: no admin:*, no subscription:manage, no tenant:manage
  ],

  // ─────────────────────────────────────────────────────────────────────────
  // Commercial — scoped to own/assigned records; no user or settings management
  // ─────────────────────────────────────────────────────────────────────────
  commercial: [
    // Prospects — own-scoped only
    'prospect:read:own',
    'prospect:write:own',

    // Opportunities — own-scoped only
    'opportunity:read:own',
    'opportunity:write:own',

    // Pipeline (read only — to see the board's stages)
    'pipeline:read',

    // Tasks — own-scoped only
    'task:read:own',
    'task:write:own',

    // Activities
    'activity:read',
    'activity:write',

    // Conversations (all assigned to self)
    'conversation:read',
    'conversation:write',
    'conversation:close',

    // Calendar
    'calendar:read',
    'calendar:write',

    // Products (read only — for quoting)
    'product:read',

    // Quotes
    'quote:read',
    'quote:write',
    'quote:send',

    // Documents (read only)
    'document:read',

    // Analytics (personal dashboard)
    'analytics:read',

    // Knowledge Base (read only)
    'knowledge_base:read',

    // Notifications (own)
    'notification:read',

    // Widget chat
    'widget:chat',

    // NOTE: no user:*, no settings:*, no billing:*, no admin:*
  ],
};
