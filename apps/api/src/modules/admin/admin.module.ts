/**
 * AdminModule — SaaS platform administration.
 *
 * Provides full control over tenants, plans, subscriptions, system monitoring,
 * impersonation, and support views. All endpoints require saas_admin role.
 *
 * Architecture:
 *  AdminTenantsController    ──► AdminTenantsService
 *  AdminStatsController      ──► AdminStatsService
 *  AdminPlansController      ──► AdminPlansService
 *  AdminSubscriptionsController ► AdminSubscriptionsService ──► StripeService
 *  AdminMonitoringController ──► AdminMonitoringService
 *  AdminImpersonationController ► AdminImpersonationService ──► JwtService
 *  AdminSupportController    ──► AdminSupportService
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';

// Entities
import { Plan } from './entities/plan.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { User } from '../users/entities/user.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import { Subscription } from '../payments/entities/subscription.entity';

// Auth (for JwtService in impersonation)
import { AuthModule } from '../auth/auth.module';

// Payments (for StripeService in subscription overrides)
import { PaymentsModule } from '../payments/payments.module';

// Services
import { AdminTenantsService } from './admin-tenants.service';
import { AdminStatsService } from './admin-stats.service';
import { AdminPlansService } from './admin-plans.service';
import { AdminSubscriptionsService } from './admin-subscriptions.service';
import { AdminMonitoringService } from './admin-monitoring.service';
import { AdminImpersonationService } from './admin-impersonation.service';
import { AdminSupportService } from './admin-support.service';

// Controllers
import { AdminTenantsController } from './admin-tenants.controller';
import {
  AdminStatsController,
  AdminPlansController,
} from './admin-stats-plans.controller';
import {
  AdminMonitoringController,
  AdminImpersonationController,
  AdminSubscriptionsController,
  AdminSupportController,
} from './admin-misc.controller';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([Plan, Tenant, User, AuditLog, Subscription]),
    AuthModule, // exports JwtService, JwtModule — needed for impersonation token signing
    PaymentsModule, // exports StripeService — needed for credit application
  ],
  controllers: [
    AdminTenantsController,
    AdminStatsController,
    AdminPlansController,
    AdminMonitoringController,
    AdminImpersonationController,
    AdminSubscriptionsController,
    AdminSupportController,
  ],
  providers: [
    AdminTenantsService,
    AdminStatsService,
    AdminPlansService,
    AdminSubscriptionsService,
    AdminMonitoringService,
    AdminImpersonationService,
    AdminSupportService,
  ],
  exports: [AdminPlansService, AdminTenantsService],
})
export class AdminModule {}
