/**
 * AdminSubscriptionsService — admin-level subscription overrides.
 *
 * Bypasses Stripe checkout flow when needed:
 *  - Partners / free trials granted directly
 *  - Credit adjustments for service disruptions
 *  - Emergency plan override by SaaS admin
 */
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Tenant } from '../tenants/entities/tenant.entity';
import {
  Subscription,
  SubscriptionStatus,
} from '../payments/entities/subscription.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import { Plan } from './entities/plan.entity';
import { OverridePlanDto, ApplyCreditDto } from './dto/admin-subscription.dto';
import { StripeService } from '../payments/stripe.service';

@Injectable()
export class AdminSubscriptionsService {
  private readonly logger = new Logger(AdminSubscriptionsService.name);

  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(Plan)
    private readonly planRepo: Repository<Plan>,
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
    private readonly stripeService: StripeService,
  ) {}

  /**
   * Override a tenant's plan without going through Stripe Checkout.
   * Creates a local Subscription record marked as admin-override.
   */
  async overridePlan(
    tenantId: string,
    dto: OverridePlanDto,
    adminUserId: string,
  ): Promise<{ tenant: Tenant; subscription: Subscription }> {
    const tenant = await this.findTenant(tenantId);
    const plan = await this.planRepo.findOne({ where: { id: dto.planId } });
    if (!plan) throw new NotFoundException(`Plan ${dto.planId} not found`);

    // Create local subscription record (no Stripe subscription — admin override)
    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setFullYear(periodEnd.getFullYear() + 1); // 1-year grant

    const existing = await this.subscriptionRepo.findOne({
      where: { tenantId },
    });

    let subscription: Subscription;
    if (existing) {
      Object.assign(existing, {
        planId: dto.planId,
        status: SubscriptionStatus.ACTIVE,
        billingInterval: dto.billingInterval,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
        metadata: {
          adminOverride: true,
          reason: dto.reason,
          overriddenBy: adminUserId,
        },
      });
      subscription = await this.subscriptionRepo.save(existing);
    } else {
      subscription = await this.subscriptionRepo.save(
        this.subscriptionRepo.create({
          tenantId,
          planId: dto.planId,
          status: SubscriptionStatus.ACTIVE,
          billingInterval: dto.billingInterval,
          amount: 0, // admin override — no charge
          currency: plan.currency,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd: false,
          stripeSubscriptionId: null,
          stripeCustomerId: null,
          metadata: {
            adminOverride: true,
            reason: dto.reason,
            overriddenBy: adminUserId,
          },
        }),
      );
    }

    // Activate plan on the tenant
    tenant.planId = dto.planId;
    const savedTenant = await this.tenantRepo.save(tenant);

    await this.audit(
      tenantId,
      adminUserId,
      'admin.subscription.override',
      tenantId,
      undefined,
      {
        planId: dto.planId,
        billingInterval: dto.billingInterval,
        reason: dto.reason,
      },
    );

    this.logger.log(
      `Admin ${adminUserId} overrode plan for tenant ${tenantId} → ${plan.slug}`,
    );
    return { tenant: savedTenant, subscription };
  }

  /**
   * Apply a credit or debit adjustment to a tenant's Stripe balance.
   * Falls back to a local audit log entry if Stripe customer is not set up.
   */
  async applyCredit(
    tenantId: string,
    dto: ApplyCreditDto,
    adminUserId: string,
  ): Promise<{ applied: boolean; message: string }> {
    const sub = await this.subscriptionRepo.findOne({ where: { tenantId } });

    let stripeApplied = false;

    if (sub?.stripeCustomerId) {
      try {
        // Apply credit as a Stripe customer balance transaction
        // Stripe expects amount in cents and negative = credit
        await (
          this.stripeService as unknown as {
            stripe: {
              customers: {
                createBalanceTransaction: (
                  customerId: string,
                  params: object,
                ) => Promise<unknown>;
              };
            };
          }
        ).stripe?.customers.createBalanceTransaction(sub.stripeCustomerId, {
          amount: Math.round(dto.amount * -100), // negative = credit to customer
          currency: dto.currency.toLowerCase(),
          description: dto.reason,
        });
        stripeApplied = true;
      } catch (err) {
        this.logger.warn(
          `Stripe credit failed for tenant ${tenantId}: ${String(err)}`,
        );
      }
    }

    await this.audit(
      tenantId,
      adminUserId,
      'admin.subscription.credit',
      tenantId,
      undefined,
      {
        amount: dto.amount,
        currency: dto.currency,
        reason: dto.reason,
        stripeApplied,
      },
    );

    const message = stripeApplied
      ? `Credit of ${dto.amount} ${dto.currency} applied to Stripe balance`
      : `Credit recorded in audit log (no Stripe customer linked)`;

    this.logger.log(
      `Admin ${adminUserId} applied credit to tenant ${tenantId}: ${message}`,
    );
    return { applied: true, message };
  }

  /**
   * Cancel a tenant's subscription immediately (not at period end).
   * Clears tenant.planId.
   */
  async cancelImmediately(
    tenantId: string,
    reason: string,
    adminUserId: string,
  ): Promise<Subscription | null> {
    const tenant = await this.findTenant(tenantId);
    const sub = await this.subscriptionRepo.findOne({ where: { tenantId } });

    if (sub?.stripeSubscriptionId) {
      try {
        // Cancel immediately on Stripe (atPeriodEnd = false)
        const stripeSub = await this.stripeService.cancelSubscription(
          sub.stripeSubscriptionId,
          false,
        );
        this.logger.log(
          `Stripe subscription ${sub.stripeSubscriptionId} cancelled immediately`,
        );
        void stripeSub;
      } catch (err) {
        this.logger.warn(
          `Stripe cancel failed for ${tenantId}: ${String(err)}`,
        );
      }
    }

    if (sub) {
      sub.status = SubscriptionStatus.CANCELLED;
      sub.cancelledAt = new Date();
      await this.subscriptionRepo.save(sub);
    }

    tenant.planId = null;
    await this.tenantRepo.save(tenant);

    await this.audit(
      tenantId,
      adminUserId,
      'admin.subscription.cancel',
      tenantId,
      undefined,
      { reason, immediate: true },
    );
    this.logger.warn(
      `Admin ${adminUserId} cancelled subscription for tenant ${tenantId}: ${reason}`,
    );

    return sub ?? null;
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private async findTenant(tenantId: string): Promise<Tenant> {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException(`Tenant ${tenantId} not found`);
    return tenant;
  }

  private async audit(
    tenantId: string | null,
    userId: string,
    action: string,
    resourceId: string,
    oldValues?: Record<string, unknown>,
    newValues?: Record<string, unknown>,
  ) {
    try {
      await this.auditRepo.save(
        this.auditRepo.create({
          tenantId,
          userId,
          action,
          resourceType: 'subscription',
          resourceId,
          oldValues,
          newValues,
          metadata: {},
        }),
      );
    } catch (err) {
      this.logger.error(`Audit failed for ${action}: ${String(err)}`);
    }
  }
}
