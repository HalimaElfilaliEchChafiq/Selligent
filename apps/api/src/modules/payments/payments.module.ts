/**
 * PaymentsModule — Stripe subscription billing infrastructure.
 *
 * Architecture:
 *  PaymentsController ──► SubscriptionService ──► StripeService (SDK)
 *                    └──► WebhookService      ──► SubscriptionService
 *                    └──► UsageMeterService   ──► Redis (plan cache)
 *
 * Exports:
 *  UsageMeterService  — for use in PlanFeatureGuard (other modules)
 *  SubscriptionService — for use in admin/ops modules
 *
 * Note: Plan entity lives in the admin module (no tenant_id column).
 *       Tenant entity lives in the tenants module.
 *       Both are imported here via TypeOrmModule.forFeature().
 *       No circular dependency exists since AdminModule and TenantsModule
 *       do not import PaymentsModule.
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';

// Payments entities
import { Subscription } from './entities/subscription.entity';
import { Invoice } from './entities/invoice.entity';
import { Coupon } from './entities/coupon.entity';
import { UsageRecord } from './entities/usage-record.entity';

// Cross-module entities (no circular dep — accessed read-only)
import { Plan } from '../admin/entities/plan.entity';
import { Tenant } from '../tenants/entities/tenant.entity';

// Services & Controller
import { StripeService } from './stripe.service';
import { SubscriptionService } from './subscription.service';
import { WebhookService } from './webhook.service';
import { UsageMeterService } from './usage-meter.service';
import { PaymentsController } from './payments.controller';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([
      // Payments-owned entities
      Subscription,
      Invoice,
      Coupon,
      UsageRecord,
      // Cross-module reads (Plan, Tenant) — safe, no ownership overlap
      Plan,
      Tenant,
    ]),
  ],
  controllers: [PaymentsController],
  providers: [
    StripeService,
    SubscriptionService,
    WebhookService,
    UsageMeterService,
  ],
  exports: [
    // Exported for PlanFeatureGuard and any module that needs billing context
    UsageMeterService,
    SubscriptionService,
    StripeService,
  ],
})
export class PaymentsModule {}
