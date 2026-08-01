/**
 * Plan feature guard (placeholder).
 * Checks whether the tenant's subscription plan includes the requested feature.
 * TODO: Implement plan lookup from TenantsService once available.
 */
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';

@Injectable()
export class PlanFeatureGuard implements CanActivate {
  canActivate(_context: ExecutionContext): boolean {
    // TODO: Check request.user.tenant.plan.features against required feature metadata
    return true;
  }
}
