/**
 * SubscriptionService — subscription lifecycle business logic.
 *
 * Responsibilities:
 *  - Create/retrieve Stripe customers linked to tenants
 *  - Create Stripe Checkout sessions for new subscriptions
 *  - Handle plan upgrades, downgrades, cancellations, reactivations
 *  - Sync Stripe subscription state back to the local DB
 *  - Provide billing portal access
 *  - Expose invoice history
 *
 * The tenant's current plan is stored on tenant.planId after a successful
 * checkout (updated by WebhookService on checkout.session.completed).
 */
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import Stripe from 'stripe';

import { StripeService } from './stripe.service';
import {
  Subscription,
  SubscriptionStatus,
  BillingInterval,
} from './entities/subscription.entity';
import { Invoice, InvoiceStatus } from './entities/invoice.entity';
import { Plan } from '../admin/entities/plan.entity';
import { Tenant } from '../tenants/entities/tenant.entity';

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(
    private readonly stripe: StripeService,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(Plan)
    private readonly planRepo: Repository<Plan>,
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    private readonly dataSource: DataSource,
  ) {}

  // ─── Stripe Customer ────────────────────────────────────────────────────────

  /**
   * Return the Stripe customer ID for a tenant, creating one if it doesn't exist.
   * The stripe_customer_id is stored on the active subscription; if none exists,
   * we create a new Stripe customer and store it on a placeholder subscription row.
   */
  async getOrCreateStripeCustomer(tenantId: string): Promise<string> {
    // Check for an existing subscription with a Stripe customer ID
    const existing = await this.subscriptionRepo.findOne({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });

    if (existing?.stripeCustomerId) {
      return existing.stripeCustomerId;
    }

    // Load the tenant to use its name/email for Stripe customer creation
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException(`Tenant ${tenantId} not found`);
    }

    // Try to find a user email to associate with the Stripe customer
    const adminUser = await this.dataSource.query<Array<{ email: string }>>(
      `SELECT email FROM users
       WHERE tenant_id = $1 AND role = 'admin' AND deleted_at IS NULL
       ORDER BY created_at ASC LIMIT 1`,
      [tenantId],
    );

    const stripeCustomer = await this.stripe.createCustomer({
      tenantId,
      name: tenant.name,
      email: adminUser[0]?.email ?? `tenant-${tenantId}@selligent.internal`,
    });

    this.logger.log(
      `Created Stripe customer ${stripeCustomer.id} for tenant ${tenantId}`,
    );

    // Store the customer ID on a new draft subscription row for future retrieval
    if (existing) {
      await this.subscriptionRepo.update(existing.id, {
        stripeCustomerId: stripeCustomer.id,
      });
    }

    return stripeCustomer.id;
  }

  // ─── Checkout ───────────────────────────────────────────────────────────────

  async createCheckoutSession(
    tenantId: string,
    planId: string,
    interval: BillingInterval,
    successUrl: string,
    cancelUrl: string,
    promotionCode?: string,
  ): Promise<{ url: string }> {
    const plan = await this.planRepo.findOne({ where: { id: planId } });
    if (!plan) throw new NotFoundException(`Plan ${planId} not found`);

    const priceId =
      interval === BillingInterval.YEARLY
        ? plan.stripePriceIdYearly
        : plan.stripePriceIdMonthly;

    if (!priceId) {
      throw new BadRequestException(
        `Plan "${plan.name}" has no Stripe price configured for ${interval} billing`,
      );
    }

    const customerId = await this.getOrCreateStripeCustomer(tenantId);

    const session = await this.stripe.createCheckoutSession({
      customerId,
      priceId,
      successUrl,
      cancelUrl,
      trialDays: plan.trialDays > 0 ? plan.trialDays : undefined,
      promotionCode,
      metadata: { tenantId, planId, interval },
    });

    return { url: session.url! };
  }

  // ─── Billing Portal ─────────────────────────────────────────────────────────

  async getBillingPortalUrl(
    tenantId: string,
    returnUrl: string,
  ): Promise<{ url: string }> {
    const customerId = await this.getOrCreateStripeCustomer(tenantId);
    const session = await this.stripe.createBillingPortalSession(
      customerId,
      returnUrl,
    );
    return { url: session.url };
  }

  // ─── Current Subscription ───────────────────────────────────────────────────

  async getCurrentSubscription(tenantId: string): Promise<Subscription | null> {
    return this.subscriptionRepo.findOne({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async getCurrentSubscriptionWithPlan(
    tenantId: string,
  ): Promise<{ subscription: Subscription | null; plan: Plan | null }> {
    const subscription = await this.getCurrentSubscription(tenantId);
    let plan: Plan | null = null;

    if (subscription?.planId) {
      plan = await this.planRepo.findOne({
        where: { id: subscription.planId },
      });
    }

    return { subscription, plan };
  }

  // ─── Plan Changes ───────────────────────────────────────────────────────────

  async changePlan(
    tenantId: string,
    newPlanId: string,
    interval: BillingInterval,
  ): Promise<Subscription> {
    const subscription = await this.getActiveSubscription(tenantId);

    const plan = await this.planRepo.findOne({ where: { id: newPlanId } });
    if (!plan) throw new NotFoundException(`Plan ${newPlanId} not found`);

    const priceId =
      interval === BillingInterval.YEARLY
        ? plan.stripePriceIdYearly
        : plan.stripePriceIdMonthly;

    if (!priceId) {
      throw new BadRequestException(
        `Plan "${plan.name}" has no Stripe price for ${interval} billing`,
      );
    }

    if (!subscription.stripeSubscriptionId) {
      throw new BadRequestException(
        'Cannot change plan on a subscription not managed by Stripe',
      );
    }

    const stripeSubscription = await this.stripe.changePlan(
      subscription.stripeSubscriptionId,
      priceId,
    );

    return this.syncStripeSubscriptionToDb(stripeSubscription, {
      tenantId,
      planId: newPlanId,
      billingInterval: interval,
    });
  }

  // ─── Cancel / Reactivate ────────────────────────────────────────────────────

  async cancelSubscription(
    tenantId: string,
    atPeriodEnd = true,
  ): Promise<Subscription> {
    const subscription = await this.getActiveSubscription(tenantId);

    if (!subscription.stripeSubscriptionId) {
      throw new BadRequestException('No Stripe subscription to cancel');
    }

    const stripeSubscription = await this.stripe.cancelSubscription(
      subscription.stripeSubscriptionId,
      atPeriodEnd,
    );

    return this.syncStripeSubscriptionToDb(stripeSubscription, { tenantId });
  }

  async reactivateSubscription(tenantId: string): Promise<Subscription> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });

    if (!subscription?.stripeSubscriptionId) {
      throw new BadRequestException('No Stripe subscription to reactivate');
    }

    if (
      subscription.status === SubscriptionStatus.CANCELLED &&
      !subscription.cancelAtPeriodEnd
    ) {
      throw new BadRequestException(
        'Subscription is fully cancelled. Please create a new subscription.',
      );
    }

    const stripeSubscription = await this.stripe.reactivateSubscription(
      subscription.stripeSubscriptionId,
    );

    return this.syncStripeSubscriptionToDb(stripeSubscription, { tenantId });
  }

  // ─── Coupon ─────────────────────────────────────────────────────────────────

  async applyCoupon(tenantId: string, code: string): Promise<Subscription> {
    const subscription = await this.getActiveSubscription(tenantId);

    if (!subscription.stripeSubscriptionId) {
      throw new BadRequestException('No active Stripe subscription');
    }

    const stripeSubscription = await this.stripe.applyPromoCode(
      subscription.stripeSubscriptionId,
      code,
    );

    return this.syncStripeSubscriptionToDb(stripeSubscription, { tenantId });
  }

  // ─── Invoices ───────────────────────────────────────────────────────────────

  async getInvoices(
    tenantId: string,
    page = 1,
    pageSize = 20,
  ): Promise<{
    items: Invoice[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const [items, total] = await this.invoiceRepo.findAndCount({
      where: { tenantId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return { items, total, page, pageSize };
  }

  // ─── Sync helpers ────────────────────────────────────────────────────────────

  /**
   * Sync a Stripe Subscription object into our local DB.
   * Called by WebhookService and after direct API changes.
   */
  async syncStripeSubscriptionToDb(
    stripeSub: Stripe.Subscription,
    overrides?: {
      tenantId?: string;
      planId?: string;
      billingInterval?: BillingInterval;
    },
  ): Promise<Subscription> {
    // Resolve tenantId from Stripe metadata or override
    const tenantId =
      overrides?.tenantId ??
      (stripeSub.metadata?.tenantId as string | undefined);

    if (!tenantId) {
      throw new BadRequestException(
        `Cannot sync Stripe subscription ${stripeSub.id}: no tenantId found`,
      );
    }

    const existing = await this.subscriptionRepo.findOne({
      where: { stripeSubscriptionId: stripeSub.id },
    });

    const status = this.mapStripeStatus(stripeSub.status);
    const item = stripeSub.items.data[0];
    // In Stripe v22, pricing is on item.price (still present but price is StripePrice)
    const unitAmount =
      (item?.price as { unit_amount?: number | null } | undefined)
        ?.unit_amount ?? 0;
    const amount = unitAmount / 100;
    const currency = (
      (item?.price as { currency?: string } | undefined)?.currency ?? 'usd'
    ).toUpperCase();
    // In Stripe v22, period dates are top-level on the subscription (still present)
    const rawSub = stripeSub as unknown as Record<string, number | null>;
    const periodStart = rawSub['current_period_start'] as
      number | null | undefined;
    const periodEnd = rawSub['current_period_end'] as number | null | undefined;

    const planId =
      overrides?.planId ??
      (stripeSub.metadata?.planId as string | undefined) ??
      existing?.planId;

    const billingInterval =
      overrides?.billingInterval ??
      (stripeSub.metadata?.interval as BillingInterval | undefined) ??
      existing?.billingInterval ??
      BillingInterval.MONTHLY;

    if (existing) {
      Object.assign(existing, {
        status,
        amount,
        currency,
        billingInterval,
        planId: planId ?? existing.planId,
        cancelAtPeriodEnd: stripeSub.cancel_at_period_end,
        cancelledAt: stripeSub.canceled_at
          ? new Date(stripeSub.canceled_at * 1000)
          : null,
        currentPeriodStart: periodStart ? new Date(periodStart * 1000) : null,
        currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
        trialEndsAt: stripeSub.trial_end
          ? new Date(stripeSub.trial_end * 1000)
          : null,
      });
      return this.subscriptionRepo.save(existing);
    }

    // Create new subscription record
    const subscription = this.subscriptionRepo.create({
      tenantId,
      planId: planId ?? '',
      stripeSubscriptionId: stripeSub.id,
      stripeCustomerId:
        typeof stripeSub.customer === 'string'
          ? stripeSub.customer
          : stripeSub.customer.id,
      status,
      amount,
      currency,
      billingInterval,
      cancelAtPeriodEnd: stripeSub.cancel_at_period_end,
      cancelledAt: stripeSub.canceled_at
        ? new Date(stripeSub.canceled_at * 1000)
        : null,
      currentPeriodStart: periodStart ? new Date(periodStart * 1000) : null,
      currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
      trialEndsAt: stripeSub.trial_end
        ? new Date(stripeSub.trial_end * 1000)
        : null,
    });

    return this.subscriptionRepo.save(subscription);
  }

  /**
   * Sync a Stripe Invoice into our local DB.
   */
  async syncStripeInvoiceToDb(
    stripeInvoice: Stripe.Invoice,
    tenantId: string,
  ): Promise<Invoice> {
    const existing = await this.invoiceRepo.findOne({
      where: { stripeInvoiceId: stripeInvoice.id },
    });

    // In Stripe v22, invoice.parent?.subscription_details?.subscription holds the subscription ID
    const rawInvoice = stripeInvoice as unknown as Record<string, unknown>;
    const stripeSubId =
      typeof rawInvoice['subscription'] === 'string'
        ? (rawInvoice['subscription'] as string)
        : undefined;

    const subscription = stripeSubId
      ? await this.subscriptionRepo.findOne({
          where: { stripeSubscriptionId: stripeSubId, tenantId },
        })
      : null;

    const data = {
      tenantId,
      stripeInvoiceId: stripeInvoice.id,
      invoiceNumber: stripeInvoice.number ?? `INV-${Date.now()}`,
      status: this.mapInvoiceStatus(stripeInvoice.status),
      amountDue: stripeInvoice.amount_due / 100,
      amountPaid: stripeInvoice.amount_paid / 100,
      currency: stripeInvoice.currency.toUpperCase(),
      periodStart: stripeInvoice.period_start
        ? new Date(stripeInvoice.period_start * 1000)
        : null,
      periodEnd: stripeInvoice.period_end
        ? new Date(stripeInvoice.period_end * 1000)
        : null,
      dueDate: stripeInvoice.due_date
        ? new Date(stripeInvoice.due_date * 1000)
        : null,
      paidAt:
        stripeInvoice.status === 'paid' &&
        stripeInvoice.status_transitions.paid_at
          ? new Date(stripeInvoice.status_transitions.paid_at * 1000)
          : null,
      pdfUrl: stripeInvoice.invoice_pdf,
      subscriptionId: subscription?.id ?? null,
      lineItems: (stripeInvoice.lines?.data ?? []).map((line) => ({
        description: line.description ?? '',
        quantity: line.quantity ?? 1,
        unitAmount:
          (
            (line as unknown as Record<string, unknown>)['price'] as
              { unit_amount?: number } | undefined
          )?.unit_amount ?? 0 / 100,
        total: line.amount / 100,
      })),
    };

    if (existing) {
      Object.assign(existing, data);
      return this.invoiceRepo.save(existing);
    }

    return this.invoiceRepo.save(this.invoiceRepo.create(data));
  }

  // ─── Private helpers ────────────────────────────────────────────────────────

  private async getActiveSubscription(tenantId: string): Promise<Subscription> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });

    if (!subscription) {
      throw new NotFoundException(
        `No subscription found for tenant ${tenantId}`,
      );
    }

    return subscription;
  }

  private mapStripeStatus(
    stripeStatus: Stripe.Subscription.Status,
  ): SubscriptionStatus {
    const map: Record<string, SubscriptionStatus> = {
      trialing: SubscriptionStatus.TRIALING,
      active: SubscriptionStatus.ACTIVE,
      past_due: SubscriptionStatus.PAST_DUE,
      canceled: SubscriptionStatus.CANCELLED,
      unpaid: SubscriptionStatus.UNPAID,
      paused: SubscriptionStatus.PAUSED,
    };
    return map[stripeStatus] ?? SubscriptionStatus.ACTIVE;
  }

  private mapInvoiceStatus(
    stripeStatus: Stripe.Invoice.Status | null,
  ): InvoiceStatus {
    const map: Record<string, InvoiceStatus> = {
      draft: InvoiceStatus.DRAFT,
      open: InvoiceStatus.OPEN,
      paid: InvoiceStatus.PAID,
      void: InvoiceStatus.VOID,
      uncollectible: InvoiceStatus.UNCOLLECTIBLE,
    };
    return map[stripeStatus ?? 'draft'] ?? InvoiceStatus.DRAFT;
  }
}
