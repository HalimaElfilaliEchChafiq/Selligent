/**
 * Role constants and default permission sets for each user role.
 */
import { UserRole } from '../types/user.types';

/** All role values as an array (useful for validation) */
export const ALL_ROLES = Object.values(UserRole);

/** Hierarchy weight — higher = more permissions */
export const ROLE_HIERARCHY: Record<UserRole, number> = {
  [UserRole.SAAS_ADMIN]: 100,
  [UserRole.COMPANY_ADMIN]: 50,
  [UserRole.COMMERCIAL]: 10,
};

/** Default permissions granted to each role */
export const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, string[]> = {
  [UserRole.SAAS_ADMIN]: [
    // Full platform access
    'tenant:read',
    'tenant:write',
    'tenant:delete',
    'tenant:suspend',
    'user:read',
    'user:write',
    'user:delete',
    'user:invite',
    'prospect:read',
    'prospect:write',
    'prospect:delete',
    'conversation:read',
    'conversation:write',
    'conversation:assign',
    'product:read',
    'product:write',
    'product:delete',
    'quote:read',
    'quote:write',
    'quote:delete',
    'quote:send',
    'analytics:read',
    'settings:manage',
    'billing:manage',
    'crm:manage',
    'ai:manage',
    'admin:access',
  ],
  [UserRole.COMPANY_ADMIN]: [
    // Full access within their tenant
    'user:read',
    'user:write',
    'user:invite',
    'prospect:read',
    'prospect:write',
    'prospect:delete',
    'conversation:read',
    'conversation:write',
    'conversation:assign',
    'product:read',
    'product:write',
    'product:delete',
    'quote:read',
    'quote:write',
    'quote:delete',
    'quote:send',
    'analytics:read',
    'settings:manage',
    'crm:manage',
    'ai:manage',
  ],
  [UserRole.COMMERCIAL]: [
    // Scoped to their own prospects/conversations
    'prospect:read',
    'prospect:write',
    'conversation:read',
    'conversation:write',
    'product:read',
    'quote:read',
    'quote:write',
    'quote:send',
    'analytics:read',
  ],
};
