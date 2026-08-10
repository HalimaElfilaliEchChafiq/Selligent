/**
 * PlanFeatureGuard — enforces @RequireFeature() metadata on routes.
 *
 * Flow:
 *  1. Read @RequireFeature('featureName') metadata from the route
 *  2. If none, pass through (no feature restriction)
 *  3. Load the tenant's current plan via UsageMeterService (Redis-cached)
 *  4. Check plan.features[featureName] — must be true
 *  5. Throw 402 Payment Required if the feature is not included in the plan
 *
 * Usage:
 *   @UseGuards(JwtAuthGuard, PlanFeatureGuard)
 *   @RequireFeature('voiceAi')
 *   @Post('voice-call')
 *   async startVoiceCall() { ... }
 *
 * Note: This guard requires UsageMeterService to be available in the module's
 * DI context. Import PaymentsModule (which exports UsageMeterService) into any
 * module that uses this guard, or register UsageMeterService globally.
 */
import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';

import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { PLAN_FEATURE_KEY } from '../decorators/plan-feature.decorator';
import { UsageMeterService } from '../../modules/payments/usage-meter.service';
import type { PlanFeatures } from '../../modules/admin/entities/plan.entity';

interface AuthenticatedRequest extends Request {
  user?: { tenantId?: string };
  tenantId?: string;
}

@Injectable()
export class PlanFeatureGuard implements CanActivate {
  private readonly logger = new Logger(PlanFeatureGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly usageMeter: UsageMeterService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // ── 1. Skip @Public() routes ──────────────────────────────────────────────
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    // ── 2. Read required feature from metadata ────────────────────────────────
    const requiredFeature = this.reflector.getAllAndOverride<
      keyof PlanFeatures | undefined
    >(PLAN_FEATURE_KEY, [context.getHandler(), context.getClass()]);

    if (!requiredFeature) return true; // no feature restriction on this route

    // ── 3. Resolve tenantId ───────────────────────────────────────────────────
    if (context.getType() !== 'http') return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    const tenantId = request.user?.tenantId ?? request.tenantId;

    if (!tenantId) {
      // JwtAuthGuard should have blocked unauthenticated requests already.
      // This is a safety net.
      throw new HttpException(
        'Authentication required to check plan features',
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    // ── 4. Load plan and check feature ────────────────────────────────────────
    try {
      const { plan } = await this.usageMeter.getTenantPlanData(tenantId);

      // No plan assigned — deny access to gated features
      if (!plan) {
        throw new HttpException(
          {
            message: `Feature "${requiredFeature}" requires an active subscription.`,
            error: 'PLAN_FEATURE_REQUIRED',
            feature: requiredFeature,
          },
          HttpStatus.PAYMENT_REQUIRED,
        );
      }

      const hasFeature = plan.features[requiredFeature] === true;

      if (!hasFeature) {
        this.logger.debug(
          `Tenant ${tenantId} on plan "${plan.name}" lacks feature "${requiredFeature}"`,
        );
        throw new HttpException(
          {
            message: `Your current plan ("${plan.name}") does not include "${requiredFeature}". Please upgrade to access this feature.`,
            error: 'PLAN_FEATURE_REQUIRED',
            feature: requiredFeature,
            currentPlan: plan.slug,
          },
          HttpStatus.PAYMENT_REQUIRED,
        );
      }

      return true;
    } catch (err) {
      if (err instanceof HttpException) throw err;

      // Plan lookup failed — fail open to avoid blocking customers on infra issues
      this.logger.error(
        `PlanFeatureGuard: plan lookup failed for tenant ${tenantId}: ${String(err)}. Allowing request.`,
      );
      return true;
    }
  }
}
