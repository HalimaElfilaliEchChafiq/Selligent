/**
 * Tenant resolver middleware.
 *
 * Extracts tenantId from the JWT Authorization header and stores it in two places:
 *
 *  1. req.tenantId — backward compat for @CurrentTenant() decorator
 *  2. ClsService   — async context store, accessible in any service
 *
 * Why decode the JWT payload here instead of reading req.user?
 * NestJS middleware runs BEFORE Passport guards, so req.user is always
 * undefined at this point. We decode the payload (without verifying the
 * signature — that is Passport's job) purely to extract tenantId early
 * enough to set up the CLS context for the rest of the request pipeline.
 *
 * Security: We do NOT use this tenantId for authorization decisions.
 * The JwtAuthGuard + JwtStrategy run afterward and enforce signature validity.
 *
 * CLS context: Because ClsModule.forRoot is configured with middleware.mount: false,
 * we must explicitly call cls.run() to create the AsyncLocalStorage context for
 * each request. Without it, cls.set() throws "No CLS context available".
 *
 * @note PostgreSQL SET app.current_tenant_id is intentionally omitted.
 * It will be added as a hardening step when RLS policies are written.
 */
import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { ClsService } from 'nestjs-cls';

interface RequestWithTenant extends Request {
  tenantId?: string;
}

@Injectable()
export class TenantResolverMiddleware implements NestMiddleware {
  constructor(private readonly cls: ClsService) {}

  use(req: RequestWithTenant, res: Response, next: NextFunction): void {
    // Extract tenantId from the Authorization Bearer JWT payload
    // (no signature verification — that is Passport's job)
    const tenantId =
      this.extractTenantIdFromJwt(req) ||
      (req.headers['x-tenant-id'] as string) ||
      undefined;

    // cls.run() creates the AsyncLocalStorage context for this request.
    // This is required because we set middleware.mount: false in ClsModule.forRoot.
    // All code downstream in this request (guards, interceptors, services)
    // will automatically share the same CLS store.
    this.cls.run(() => {
      if (tenantId) {
        req.tenantId = tenantId;
        this.cls.set('tenantId', tenantId);
      }
      next();
    });
  }

  /**
   * Decode the JWT payload from the Authorization header WITHOUT verifying
   * the signature. Returns the tenantId claim if present, or undefined.
   */
  private extractTenantIdFromJwt(req: Request): string | undefined {
    try {
      const authHeader = req.headers['authorization'];
      if (!authHeader?.startsWith('Bearer ')) return undefined;

      const token = authHeader.slice(7);
      const parts = token.split('.');
      if (parts.length !== 3) return undefined;

      // Base64url-decode the payload (middle part)
      const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
      const payload = JSON.parse(payloadJson) as Record<string, unknown>;

      return typeof payload['tenantId'] === 'string'
        ? payload['tenantId']
        : undefined;
    } catch {
      return undefined;
    }
  }
}
