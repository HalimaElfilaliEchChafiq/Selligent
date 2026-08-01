/**
 * Tenant resolver middleware.
 * Extracts the tenant_id from the JWT payload (already decoded by Passport)
 * or from query params and attaches it to the request object.
 * Runs after authentication middleware.
 */
import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

interface RequestWithUser extends Request {
  user?: { tenantId?: string };
  tenantId?: string;
}

@Injectable()
export class TenantResolverMiddleware implements NestMiddleware {
  use(req: RequestWithUser, _res: Response, next: NextFunction): void {
    // Extract tenantId from JWT claims (set by Passport JWT strategy)
    const tenantId =
      req.user?.tenantId || (req.headers['x-tenant-id'] as string) || undefined;

    if (tenantId) {
      req.tenantId = tenantId;
    }

    next();
  }
}
