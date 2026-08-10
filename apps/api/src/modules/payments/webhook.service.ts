/**
 * WebhookService — handles all Stripe webhook events.
 *
 * Signature verification happens in PaymentsController before this service
 * is called. This service only handles business-logic consequences.
 *
 * Handled events:
 *  checkout.session.completed         — activate subscription, update tenant.planId
 *  invoice.paid                       — mark invoice PAID
 *  invoice.payment_failed             — mark subscription past_due
 *  customer.subscription.updated      — sync status, period, plan changes
 *  customer.subscription.deleted      — mark CANCELLED, clear tenant.planId
 *  customer.subscription.trial_will_end — (logged; email reminder is future work)
 */
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import Stripe from 'stripe';

import { SubscriptionService } from './subscription.service';
import { StripeService } from './stripe.service';
import {
  Subscription,
  SubscriptionStatus,
  BillingInterval,
} from './entities/subscription.entity';
import { Tenant } from '../tenants/entities/tenant.entity';

@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);

  constructor(
    private readonly subscriptionService: SubscriptionService,
    private readonly stripeService: StripeService,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
  ) {}

  // ─── Event dispatcher ──────────────────────────────────────────────────────

  async handleEvent(event: Stripe.Event): Promise<void> {
    this.logger.log(`Processing Stripe event: ${event.type} [${event.id}]`);

    try {
      switch (event.type) {
        case 'checkout.session.completed':
          await this.handleCheckoutCompleted(
            event.data.object as Stripe.Checkout.Session,
          );
          break;

        case 'invoice.paid':
          await this.handleInvoicePaid(event.data.object as Stripe.Invoice);
          break;

        case 'invoice.payment_failed':
          await this.handleInvoicePaymentFailed(
            event.data.object as Stripe.Invoice,
          );
          break;

        case 'customer.subscription.updated':
          await this.handleSubscriptionUpdated(
            event.data.object as Stripe.Subscription,
          );
          break;

        case 'customer.subscription.deleted':
          await this.handleSubscriptionDeleted(
            event.data.object as Stripe.Subscription,
          );
          break;

        case 'customer.subscription.trial_will_end':
          await this.handleTrialWillEnd(
            event.data.object as Stripe.Subscription,
          );
          break;

        default:
          this.logger.debug(`Unhandled Stripe event type: ${event.type}`);
      }
    } catch (err) {
      // Log the error but return 200 to Stripe to prevent infinite retries.
      // Idempotent re-delivery is handled by checking existing DB state.
      this.logger.error(
        `Error processing Stripe event ${event.type} [${event.id}]: ${String(err)}`,
      );
    }
  }

  // ─── checkout.session.completed ────────────────────────────────────────────

  private async handleCheckoutCompleted(
    session: Stripe.Checkout.Session,
  ): Promise<void> {
    const tenantId = session.metadata?.tenantId;
    const planId = session.metadata?.planId;
    const interval = session.metadata?.interval;

    if (!tenantId || !planId || !session.subscription) {
      this.logger.warn(
        `checkout.session.completed missing metadata: tenantId=${tenantId}, planId=${planId}`,
      );
      return;
    }

    // Fetch the full subscription from Stripe
    const stripeSubscriptionId =
      typeof session.subscription === 'string'
        ? session.subscription
        : session.subscription.id;

    const stripeSub =
      await this.stripeService.retrieveSubscription(stripeSubscriptionId);

    // Sync to DB
    await this.subscriptionService.syncStripeSubscriptionToDb(stripeSub, {
      tenantId,
      planId,
      billingInterval: interval as unknown as BillingInterval,
    });

    // Update tenant.planId to activate plan enforcement immediately
    await this.tenantRepo.update(tenantId, { planId });

    this.logger.log(
      `Checkout completed — tenant ${tenantId} subscribed to plan ${planId}`,
    );
  }

  // ─── invoice.paid ──────────────────────────────────────────────────────────

  private async handleInvoicePaid(invoice: Stripe.Invoice): Promise<void> {
    const tenantId = await this.resolveTenantFromInvoice(invoice);
    if (!tenantId) return;

    await this.subscriptionService.syncStripeInvoiceToDb(invoice, tenantId);

    // Access invoice.subscription via raw cast (Stripe v22 moved this field)
    const rawInvoicePaid = invoice as unknown as Record<string, unknown>;
    const paidSubId =
      typeof rawInvoicePaid['subscription'] === 'string'
        ? (rawInvoicePaid['subscription'] as string)
        : undefined;

    if (paidSubId) {
      const sub = await this.subscriptionRepo.findOne({
        where: { stripeSubscriptionId: paidSubId, tenantId },
      });

      if (sub?.status === SubscriptionStatus.PAST_DUE) {
        await this.subscriptionRepo.update(sub.id, {
          status: SubscriptionStatus.ACTIVE,
        });
        this.logger.log(
          `Subscription ${sub.id} reactivated after successful payment`,
        );
      }
    }

    this.logger.log(
      `Invoice ${invoice.id} paid for tenant ${tenantId} — amount: ${invoice.amount_paid / 100} ${invoice.currency.toUpperCase()}`,
    );
  }

  // ─── invoice.payment_failed ─────────────────────────────────────────────────

  private async handleInvoicePaymentFailed(
    invoice: Stripe.Invoice,
  ): Promise<void> {
    const tenantId = await this.resolveTenantFromInvoice(invoice);
    if (!tenantId) return;

    await this.subscriptionService.syncStripeInvoiceToDb(invoice, tenantId);

    // Mark subscription as past_due
    const rawInvoiceFailed = invoice as unknown as Record<string, unknown>;
    const failedSubId =
      typeof rawInvoiceFailed['subscription'] === 'string'
        ? (rawInvoiceFailed['subscription'] as string)
        : undefined;

    if (failedSubId) {
      await this.subscriptionRepo.update(
        { stripeSubscriptionId: failedSubId, tenantId },
        { status: SubscriptionStatus.PAST_DUE },
      );
    }

    this.logger.warn(
      `Invoice payment failed for tenant ${tenantId} — invoice ${invoice.id}`,
    );
    // TODO: emit an event for the NotificationsModule to send a dunning email
  }

  // ─── customer.subscription.updated ─────────────────────────────────────────

  private async handleSubscriptionUpdated(
    stripeSub: Stripe.Subscription,
  ): Promise<void> {
    const tenantId = await this.resolveTenantFromSubscription(stripeSub);
    if (!tenantId) return;

    await this.subscriptionService.syncStripeSubscriptionToDb(stripeSub, {
      tenantId,
    });

    this.logger.log(
      `Subscription ${stripeSub.id} updated — status: ${stripeSub.status} for tenant ${tenantId}`,
    );
  }

  // ─── customer.subscription.deleted ─────────────────────────────────────────

  private async handleSubscriptionDeleted(
    stripeSub: Stripe.Subscription,
  ): Promise<void> {
    const tenantId = await this.resolveTenantFromSubscription(stripeSub);
    if (!tenantId) return;

    await this.subscriptionService.syncStripeSubscriptionToDb(stripeSub, {
      tenantId,
    });

    // Clear the tenant's active plan so plan enforcement falls back to free tier
    await this.tenantRepo.update(tenantId, { planId: null });

    this.logger.warn(
      `Subscription ${stripeSub.id} deleted — tenant ${tenantId} plan cleared`,
    );
  }

  // ─── customer.subscription.trial_will_end ───────────────────────────────────

  private async handleTrialWillEnd(
    stripeSub: Stripe.Subscription,
  ): Promise<void> {
    const tenantId = await this.resolveTenantFromSubscription(stripeSub);
    this.logger.log(
      `Trial ending soon for subscription ${stripeSub.id} (tenant: ${tenantId ?? 'unknown'})`,
    );
    // TODO: emit event for NotificationsModule to send trial-expiry reminder
  }

  // ─── Helpers ────────────────────────────────────────────────────────────────

  private async resolveTenantFromSubscription(
    stripeSub: Stripe.Subscription,
  ): Promise<string | null> {
    // First try metadata
    if (stripeSub.metadata?.tenantId) {
      return stripeSub.metadata.tenantId as string;
    }

    // Fall back to DB lookup by Stripe subscription ID
    const sub = await this.subscriptionRepo.findOne({
      where: { stripeSubscriptionId: stripeSub.id },
    });

    return sub?.tenantId ?? null;
  }

  private async resolveTenantFromInvoice(
    invoice: Stripe.Invoice,
  ): Promise<string | null> {
    // Access subscription ID via raw cast (Stripe v22 restructured Invoice fields)
    const rawInvoice = invoice as unknown as Record<string, unknown>;
    const subId =
      typeof rawInvoice['subscription'] === 'string'
        ? (rawInvoice['subscription'] as string)
        : undefined;

    if (!subId) return null;

    const sub = await this.subscriptionRepo.findOne({
      where: { stripeSubscriptionId: subId },
    });

    return sub?.tenantId ?? null;
  }
}
