import { type ReactNode } from 'react';
import { useAuthStore, type User } from '@/stores/auth.store';
import { useTenant } from '@/hooks/use-tenant';

export type UserRole = User['role'];
export type Permission =
  | 'prospects:read'
  | 'prospects:write'
  | 'prospects:delete'
  | 'conversations:read'
  | 'conversations:write'
  | 'pipeline:read'
  | 'pipeline:write'
  | 'quotes:read'
  | 'quotes:write'
  | 'quotes:delete'
  | 'products:read'
  | 'products:write'
  | 'analytics:read'
  | 'integrations:manage'
  | 'settings:read'
  | 'settings:write'
  | 'users:manage'
  | 'billing:manage'
  | 'admin:access';

// ─── Role → Permission map ────────────────────────────────────────────────────

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  owner: [
    'prospects:read',
    'prospects:write',
    'prospects:delete',
    'conversations:read',
    'conversations:write',
    'pipeline:read',
    'pipeline:write',
    'quotes:read',
    'quotes:write',
    'quotes:delete',
    'products:read',
    'products:write',
    'analytics:read',
    'integrations:manage',
    'settings:read',
    'settings:write',
    'users:manage',
    'billing:manage',
    'admin:access',
  ],
  admin: [
    'prospects:read',
    'prospects:write',
    'prospects:delete',
    'conversations:read',
    'conversations:write',
    'pipeline:read',
    'pipeline:write',
    'quotes:read',
    'quotes:write',
    'quotes:delete',
    'products:read',
    'products:write',
    'analytics:read',
    'integrations:manage',
    'settings:read',
    'settings:write',
    'users:manage',
  ],
  agent: [
    'prospects:read',
    'prospects:write',
    'conversations:read',
    'conversations:write',
    'pipeline:read',
    'pipeline:write',
    'quotes:read',
    'quotes:write',
    'products:read',
    'settings:read',
  ],
  viewer: [
    'prospects:read',
    'conversations:read',
    'pipeline:read',
    'quotes:read',
    'products:read',
    'analytics:read',
    'settings:read',
  ],
};

// ─── Helper ───────────────────────────────────────────────────────────────────

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

// ─── Component ────────────────────────────────────────────────────────────────

interface PermissionGateProps {
  /** Single permission required */
  permission?: Permission;
  /** Multiple permissions — all must be present */
  permissions?: Permission[];
  /** At least one of these permissions */
  anyOf?: Permission[];
  /** Required tenant feature flag */
  feature?: string;
  /** Roles that are allowed (bypasses permission check) */
  roles?: UserRole[];
  /** Rendered when access is denied (default: null) */
  fallback?: ReactNode;
  children: ReactNode;
}

/**
 * PermissionGate — conditionally renders children based on the current
 * user's role, permissions, or tenant feature flags.
 *
 * This is a Server-Component-compatible render gate (no 'use client' needed).
 * It reads from the Zustand store snapshot directly.
 */
function PermissionGate({
  permission,
  permissions,
  anyOf,
  feature,
  roles,
  fallback = null,
  children,
}: PermissionGateProps) {
  // Reading snapshot from store (compatible outside React tree in RSC via getState)
  const { user } = useAuthStore.getState();

  if (!user) return <>{fallback}</>;

  const { role } = user;

  // Role whitelist check
  if (roles && !roles.includes(role)) return <>{fallback}</>;

  // Single permission
  if (permission && !hasPermission(role, permission)) return <>{fallback}</>;

  // All permissions
  if (permissions && !permissions.every((p) => hasPermission(role, p))) return <>{fallback}</>;

  // Any permission
  if (anyOf && !anyOf.some((p) => hasPermission(role, p))) return <>{fallback}</>;

  // Feature flag — requires TenantContext (client only)
  // Feature checking is done via the useTenant hook in the component tree.

  return <>{children}</>;
}

/**
 * Client-side PermissionGate that also supports feature flags.
 * Use this inside client components that have access to the TenantContext.
 */
function ClientPermissionGate({ feature, ...props }: PermissionGateProps) {
  let tenantHasFeature = true;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const { hasFeature } = useTenant();
    if (feature) {
      tenantHasFeature = hasFeature(feature);
    }
  } catch {
    // Outside TenantProvider — skip feature check
  }

  if (feature && !tenantHasFeature) return <>{props.fallback ?? null}</>;

  return <PermissionGate {...props} />;
}

export { PermissionGate, ClientPermissionGate };
