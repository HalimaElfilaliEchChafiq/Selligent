/**
 * PermissionsGuard — enforces @Permissions() metadata on every route.
 *
 * Registered globally via APP_GUARD in AppModule so it runs after JwtAuthGuard
 * on every request (including WebSocket upgrades via ExecutionContext type check).
 *
 * Logic:
 *  1. Skip if the route/controller is marked @Public() — no auth required
 *  2. Skip if no @Permissions() metadata is attached — route is auth-only
 *  3. Read the resolved permissions from request.user.permissions
 *     (populated by JwtStrategy.validate() — avoids redundant role lookup)
 *  4. Check that the user has ALL required permissions
 *  5. Detect own-resource scoping:
 *     - If a required permission is 'X:Y' but the user only has 'X:Y:own',
 *       still allow access but set request.ownResourceOnly = true
 *     - Service-layer code reads this flag to apply row-level filtering
 *  6. Throw ForbiddenException with structured INSUFFICIENT_PERMISSIONS code
 *     on failure (caught by HttpExceptionFilter → consistent error shape)
 */
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';

import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { ROLE_PERMISSIONS } from '../../modules/auth/interfaces/jwt-payload.interface';

/** Extended request type that carries the resolved user + RBAC flags. */
interface AuthenticatedRequest extends Request {
  user?: {
    role?: string;
    permissions?: string[];
    [key: string]: unknown;
  };
  /** Set to true when the user is allowed to proceed but only for their own records. */
  ownResourceOnly?: boolean;
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // ── 1. Bypass @Public() routes ───────────────────────────────────────────
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    // ── 2. No permissions required → auth-only route ──────────────────────────
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    // ── 3. Resolve user permissions ───────────────────────────────────────────
    // Non-HTTP contexts (e.g. WebSocket, RPC) — skip gracefully
    if (context.getType() !== 'http') {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;

    if (!user) {
      // JwtAuthGuard should have already rejected unauthenticated requests;
      // this is a safety net for misconfigured routes.
      throw new ForbiddenException({
        message: 'Authentication required',
        error: 'UNAUTHENTICATED',
      });
    }

    // Prefer the pre-resolved permissions array from JwtStrategy.validate().
    // Fall back to deriving from role if for some reason it is absent.
    const userPermissions: string[] =
      user.permissions ?? ROLE_PERMISSIONS[user.role ?? ''] ?? [];

    // ── 4 & 5. Check all required permissions (with :own fallback) ────────────
    let ownResourceOnly = false;

    for (const required of requiredPermissions) {
      const hasExact = userPermissions.includes(required);

      if (hasExact) {
        // Full permission — no restriction needed
        continue;
      }

      // Check if the user has the ':own' scoped variant of this permission.
      // e.g. required = 'prospect:read', user has 'prospect:read:own'
      const ownVariant = `${required}:own`;
      const hasOwn = userPermissions.includes(ownVariant);

      if (hasOwn) {
        // Permitted but restricted to own records — flag the request
        ownResourceOnly = true;
        continue;
      }

      // Neither the full permission nor the :own variant is present
      this.deny(required, userPermissions);
    }

    // Attach the own-resource flag so service layers can apply row-level filters
    if (ownResourceOnly) {
      request.ownResourceOnly = true;
    }

    return true;
  }

  /**
   * Throw a structured 403 that HttpExceptionFilter will format into:
   * { success: false, error: { statusCode: 403, error: "INSUFFICIENT_PERMISSIONS", ... } }
   */
  private deny(missing: string, userPermissions: string[]): never {
    throw new ForbiddenException({
      message: 'Insufficient permissions',
      error: 'INSUFFICIENT_PERMISSIONS',
      details: {
        required: missing,
        // Only include in non-production to aid debugging
        ...(process.env.NODE_ENV !== 'production' && {
          granted: userPermissions,
        }),
      },
    });
  }
}
