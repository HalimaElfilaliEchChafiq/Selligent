/**
 * @Permissions decorator.
 * Attaches required permissions metadata to a route handler.
 * Use: `@Permissions('users:read', 'users:write')`
 * Read by PermissionsGuard at runtime.
 */
import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'permissions';

export const Permissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
