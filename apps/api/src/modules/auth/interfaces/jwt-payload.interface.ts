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
  /** Derived permission strings, e.g. ['users:read', 'prospects:write']. */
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
 * Permissions are encoded as "<resource>:<action>" strings.
 * Extend this map as new resources are added to the platform.
 */
export const ROLE_PERMISSIONS: Record<string, string[]> = {
  saas_admin: [
    'tenants:read',
    'tenants:write',
    'tenants:delete',
    'users:read',
    'users:write',
    'users:delete',
    'admin:read',
    'admin:write',
    'analytics:read',
    'billing:read',
    'billing:write',
  ],
  company_admin: [
    'users:read',
    'users:write',
    'prospects:read',
    'prospects:write',
    'crm:read',
    'crm:write',
    'knowledge-base:read',
    'knowledge-base:write',
    'analytics:read',
    'billing:read',
    'settings:read',
    'settings:write',
    'conversations:read',
    'conversations:write',
    'quotes:read',
    'quotes:write',
  ],
  commercial: [
    'prospects:read',
    'prospects:write',
    'crm:read',
    'crm:write',
    'conversations:read',
    'conversations:write',
    'quotes:read',
    'quotes:write',
    'calendar:read',
    'calendar:write',
    'knowledge-base:read',
    'analytics:read',
  ],
};
