/**
 * @CurrentTenant decorator.
 * Extracts the tenant ID from the request context (set by TenantResolverMiddleware).
 * Use in controllers: `@CurrentTenant() tenantId: string`
 */
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.tenantId as string;
  },
);
