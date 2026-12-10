/**
 * StripeService — thin wrapper around the Stripe Node.js SDK.
 *
 * Responsibilities:
 *  - Initialise the Stripe client from STRIPE_SECRET_KEY env var
 *  - Expose clean, typed methods for all Stripe API operations
 *  - Translate Stripe errors into NestJS HTTP exceptions
 *  - Verify webhook signatures
 *
 * Business logic lives in SubscriptionService / WebhookService.
 * This service is intentionally free of domain knowledge.
 *
 * Env vars:
 *  STRIPE_SECRET_KEY      — sk_test_... or sk_live_...
 *  STRIPE_WEBHOOK_SECRET  — whsec_...
 */
import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';

@Injectable()
export class StripeService implements OnModuleInit {
  private readonly logger = new Logger(StripeService.name);
  private stripe!: Stripe;
  private webhookSecret!: string;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    const secretKey = this.config.get<string>('STRIPE_SECRET_KEY') ?? '';
    this.webhookSecret = this.config.get<string>('STRIPE_WEBHOOK_SECRET') ?? '';

    if (!secretKey) {
      this.logger.warn(
        'STRIPE_SECRET_KEY not configured — Stripe features will be unavailable',
      );
    }

    this.stripe = new Stripe(secretKey || 'sk_test_placeholder', {
      apiVersion: '2026-07-29.dahlia',
      appInfo: { name: 'Selligent', version: '1.0.0' },
    });

    this.logger.log('Stripe SDK initialized');
  }

  // ─── Customer ──────────────────────────────────────────────────────────────

  async createCustomer(params: {
    tenantId: string;
    name: string;
    email: string;
  }): Promise<Stripe.Customer> {
    return this.call(() =>
      this.stripe.customers.create({
        name: params.name,
        email: params.email,
        metadata: { tenantId: params.tenantId },
      }),
    );
  }

  async retrieveCustomer(customerId: string): Promise<Stripe.Customer> {
    return this.call(() =>
      this.stripe.customers.retrieve(customerId),
    ) as Promise<Stripe.Customer>;
  }

  // ─── Checkout ──────────────────────────────────────────────────────────────

  async createCheckoutSession(params: {
    customerId: string;
    priceId: string;
    successUrl: string;
    cancelUrl: string;
    trialDays?: number;
    promotionCode?: string;
    metadata?: Record<string, string>;
  }): Promise<Stripe.Checkout.Session> {
    return this.call(() =>
      this.stripe.checkout.sessions.create({
        customer: params.customerId,
        payment_method_types: ['card'],
        line_items: [{ price: params.priceId, quantity: 1 }],
        mode: 'subscription',
        success_url: params.successUrl,
        cancel_url: params.cancelUrl,
        allow_promotion_codes: !params.promotionCode, // allow user-entered codes if none pre-applied
        discounts: params.promotionCode
          ? [{ promotion_code: params.promotionCode }]
          : undefined,
        subscription_data: {
          trial_period_days: params.trialDays,
          metadata: params.metadata ?? {},
        },
        metadata: params.metadata ?? {},
      }),
    );
  }

  // ─── Billing Portal ────────────────────────────────────────────────────────

  async createBillingPortalSession(
    customerId: string,
    returnUrl: string,
  ): Promise<Stripe.BillingPortal.Session> {
    return this.call(() =>
      this.stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: returnUrl,
      }),
    );
  }

  // ─── Subscriptions ─────────────────────────────────────────────────────────

  async retrieveSubscription(
    stripeSubscriptionId: string,
  ): Promise<Stripe.Subscription> {
    return this.call(() =>
      this.stripe.subscriptions.retrieve(stripeSubscriptionId, {
        expand: ['latest_invoice', 'customer'],
      }),
    );
  }

  async updateSubscription(
    stripeSubscriptionId: string,
    params: Stripe.SubscriptionUpdateParams,
  ): Promise<Stripe.Subscription> {
    return this.call(() =>
      this.stripe.subscriptions.update(stripeSubscriptionId, params),
    );
  }

  async cancelSubscription(
    stripeSubscriptionId: string,
    atPeriodEnd = true,
  ): Promise<Stripe.Subscription> {
    return this.call(() =>
      this.stripe.subscriptions.update(stripeSubscriptionId, {
        cancel_at_period_end: atPeriodEnd,
      }),
    );
  }

  async reactivateSubscription(
    stripeSubscriptionId: string,
  ): Promise<Stripe.Subscription> {
    return this.call(() =>
      this.stripe.subscriptions.update(stripeSubscriptionId, {
        cancel_at_period_end: false,
      }),
    );
  }

  async changePlan(
    stripeSubscriptionId: string,
    newPriceId: string,
  ): Promise<Stripe.Subscription> {
    // Retrieve current subscription to get the item ID
    const sub = await this.retrieveSubscription(stripeSubscriptionId);
    const itemId = sub.items.data[0]?.id;

    if (!itemId) {
      throw new BadRequestException('Subscription has no items to update');
    }

    return this.call(() =>
      this.stripe.subscriptions.update(stripeSubscriptionId, {
        items: [{ id: itemId, price: newPriceId }],
        proration_behavior: 'always_invoice',
      }),
    );
  }

  async applyPromoCode(
    stripeSubscriptionId: string,
    promotionCode: string,
  ): Promise<Stripe.Subscription> {
    // Look up the promotion code object
    const promoCodes = await this.call(() =>
      this.stripe.promotionCodes.list({ code: promotionCode, active: true }),
    );

    if (!promoCodes.data[0]) {
      throw new BadRequestException(
        `Promotion code "${promotionCode}" is not valid or has expired`,
      );
    }

    return this.call(() =>
      this.stripe.subscriptions.update(stripeSubscriptionId, {
        discounts: [{ promotion_code: promoCodes.data[0].id }],
      }),
    );
  }

  // ─── Invoices ─────────────────────────────────────────────────────────────

  async retrieveInvoice(stripeInvoiceId: string): Promise<Stripe.Invoice> {
    return this.call(() => this.stripe.invoices.retrieve(stripeInvoiceId));
  }

  async listInvoices(
    customerId: string,
    limit = 20,
    startingAfter?: string,
  ): Promise<Stripe.ApiList<Stripe.Invoice>> {
    return this.call(() =>
      this.stripe.invoices.list({
        customer: customerId,
        limit,
        starting_after: startingAfter,
        expand: ['data.subscription'],
      }),
    );
  }

  // ─── Webhook ──────────────────────────────────────────────────────────────

  constructWebhookEvent(rawBody: Buffer, signature: string): Stripe.Event {
    // Without the secret, any caller could post a fake "payment succeeded"
    // or "subscription cancelled" event: refuse instead of trusting the body.
    if (!this.webhookSecret) {
      this.logger.warn(
        'Stripe webhook rejected: STRIPE_WEBHOOK_SECRET is not configured',
      );
      throw new BadRequestException(
        'Stripe webhooks are not configured on this server',
      );
    }
    if (!signature) {
      throw new BadRequestException('Missing Stripe-Signature header');
    }

    try {
      return this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        this.webhookSecret,
      );
    } catch (err) {
      throw new BadRequestException(
        `Stripe webhook signature verification failed: ${String(err)}`,
      );
    }
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  private async call<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof Stripe.errors.StripeError) {
        this.logger.error(`Stripe API error [${err.type}]: ${err.message}`);

        if (err.type === 'StripeInvalidRequestError') {
          throw new BadRequestException(`Stripe: ${err.message}`);
        }
        throw new BadGatewayException(`Stripe API error: ${err.message}`);
      }
      throw err;
    }
  }
}
