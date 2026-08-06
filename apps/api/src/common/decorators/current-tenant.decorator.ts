/**
 * @CurrentTenant decorator.
 * Extracts the tenant ID from the authenticated user's JWT payload.
 * Reads from req.user.tenantId (set by JwtStrategy after Passport decodes the token)
 * with a fallback to req.tenantId (set by TenantResolverMiddleware).
 * Use in controllers: `@CurrentTenant() tenantId: string`
 */
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined => {
    const request = ctx.switchToHttp().getRequest<{
      user?: { tenantId?: string };
      tenantId?: string;
    }>();
    // req.user is set by JwtStrategy after full token validation
    // req.tenantId is set by TenantResolverMiddleware (may be stale on auth routes)
    return request.user?.tenantId ?? request.tenantId;
  },
);
