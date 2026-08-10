/**
 * @RequireFeature() decorator — marks a route as requiring a specific plan feature.
 *
 * Usage:
 *   @UseGuards(JwtAuthGuard, PlanFeatureGuard)
 *   @RequireFeature('voiceAi')
 *   @Post('voice-call')
 *   async startVoiceCall() { ... }
 *
 * The PlanFeatureGuard reads this metadata and checks the tenant's plan.
 * Returns 402 Payment Required if the feature is not included in the tenant's plan.
 */
import { SetMetadata } from '@nestjs/common';
import type { PlanFeatures } from '../../modules/admin/entities/plan.entity';

export const PLAN_FEATURE_KEY = 'requiredPlanFeature';

export const RequireFeature = (feature: keyof PlanFeatures) =>
  SetMetadata(PLAN_FEATURE_KEY, feature);
