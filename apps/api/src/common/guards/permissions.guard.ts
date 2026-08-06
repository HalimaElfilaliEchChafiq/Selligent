/**
 * Permissions guard.
 * Checks that the authenticated user's permissions include all permissions
 * required by the @Permissions() decorator on the route handler.
 *
 * Permissions are derived from the user's role via the ROLE_PERMISSIONS map.
 * JwtStrategy.validate() returns the full User entity (which has `role` but
 * no `permissions` property), so we look up permissions here at guard time.
 */
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { ROLE_PERMISSIONS } from '../../modules/auth/interfaces/jwt-payload.interface';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const { user } = context
      .switchToHttp()
      .getRequest<{ user?: { role?: string; permissions?: string[] } }>();

    // Derive permissions from role (JwtStrategy sets the full User entity which
    // has `role` but no `permissions` field). Fall back to any permissions
    // already on the user object (e.g. from a custom strategy that does set them).
    const userPermissions: string[] =
      user?.permissions ?? ROLE_PERMISSIONS[user?.role ?? ''] ?? [];

    const hasAll = requiredPermissions.every((perm) =>
      userPermissions.includes(perm),
    );

    if (!hasAll) {
      throw new ForbiddenException('Insufficient permissions');
    }

    return true;
  }
}
