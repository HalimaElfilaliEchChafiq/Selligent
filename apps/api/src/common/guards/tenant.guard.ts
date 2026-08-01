/**
 * Tenant guard.
 * Verifies that a tenant context (tenantId) has been resolved and attached to the request.
 * Applied after JwtAuthGuard — assumes the user is already authenticated.
 */
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

@Injectable()
export class TenantGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    if (!request.tenantId) {
      throw new ForbiddenException('No tenant context found on request');
    }

    return true;
  }
}
