/**
 * PaymentsController — Stripe billing REST endpoints.
 *
 * Base: /api/v1/payments
 *
 * Authenticated routes (require JWT):
 *  POST /payments/checkout             — Create Stripe Checkout session
 *  POST /payments/portal               — Create Billing Portal session
 *  GET  /payments/subscription         — Current subscription + plan
 *  POST /payments/subscription/cancel  — Cancel at period end
 *  POST /payments/subscription/reactivate — Reactivate pending-cancel sub
 *  POST /payments/subscription/change  — Upgrade / downgrade plan
 *  POST /payments/subscription/coupon  — Apply promotion code
 *  GET  /payments/invoices             — Invoice history (paginated)
 *  GET  /payments/usage                — Usage vs. plan limits
 *
 * Public route (HMAC-verified by Stripe signature):
 *  POST /payments/webhook              — Stripe event receiver
 */
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  RawBodyRequest,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiExcludeEndpoint,
  ApiQuery,
} from '@nestjs/swagger';
import { Request } from 'express';

import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';

import { SubscriptionService } from './subscription.service';
import { WebhookService } from './webhook.service';
import { UsageMeterService } from './usage-meter.service';
import { StripeService } from './stripe.service';

import { CreateCheckoutDto } from './dto/create-checkout.dto';
import {
  ChangePlanDto,
  ApplyCouponDto,
  BillingPortalDto,
} from './dto/payments.dto';

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly subscriptionService: SubscriptionService,
    private readonly webhookService: WebhookService,
    private readonly usageMeter: UsageMeterService,
    private readonly stripeService: StripeService,
  ) {}

  // ─── Checkout ─────────────────────────────────────────────────────────────

  @Post('checkout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create a Stripe Checkout session',
    description:
      'Returns a Stripe-hosted Checkout URL the frontend should redirect to. ' +
      'On success, Stripe posts checkout.session.completed which activates the subscription.',
  })
  async createCheckout(
    @CurrentTenant() tenantId: string,
    @Body() dto: CreateCheckoutDto,
  ) {
    return this.subscriptionService.createCheckoutSession(
      tenantId,
      dto.planId,
      dto.interval,
      dto.successUrl,
      dto.cancelUrl,
      dto.promotionCode,
    );
  }

  // ─── Billing Portal ───────────────────────────────────────────────────────

  @Post('portal')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create a Stripe Billing Portal session',
    description:
      'Returns a URL for the Stripe-hosted billing portal where the customer can manage ' +
      'their payment methods, view invoices, and cancel subscriptions.',
  })
  async createPortalSession(
    @CurrentTenant() tenantId: string,
    @Body() dto: BillingPortalDto,
  ) {
    const returnUrl =
      dto.returnUrl ??
      `${process.env.WEB_URL ?? 'https://app.selligent.io'}/billing`;
    return this.subscriptionService.getBillingPortalUrl(tenantId, returnUrl);
  }

  // ─── Subscription ─────────────────────────────────────────────────────────

  @Get('subscription')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get current subscription and plan details' })
  async getSubscription(@CurrentTenant() tenantId: string) {
    return this.subscriptionService.getCurrentSubscriptionWithPlan(tenantId);
  }

  @Post('subscription/cancel')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel the current subscription',
    description:
      'Cancels at the end of the current billing period by default. ' +
      'The subscription remains active until currentPeriodEnd.',
  })
  async cancelSubscription(@CurrentTenant() tenantId: string) {
    return this.subscriptionService.cancelSubscription(tenantId, true);
  }

  @Post('subscription/reactivate')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reactivate a subscription scheduled for cancellation',
    description:
      'Removes the cancel_at_period_end flag. Only works if the subscription ' +
      'has not yet expired.',
  })
  async reactivateSubscription(@CurrentTenant() tenantId: string) {
    return this.subscriptionService.reactivateSubscription(tenantId);
  }

  @Post('subscription/change')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Upgrade or downgrade plan',
    description:
      'Immediately swaps the subscription to the new plan. ' +
      'Stripe calculates a prorated invoice for the remaining period.',
  })
  async changePlan(
    @CurrentTenant() tenantId: string,
    @Body() dto: ChangePlanDto,
  ) {
    const updated = await this.subscriptionService.changePlan(
      tenantId,
      dto.planId,
      dto.interval,
    );
    // Invalidate cached plan so limit checks reflect the new plan immediately
    await this.usageMeter.invalidatePlanCache(tenantId);
    return updated;
  }

  @Post('subscription/coupon')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Apply a promotion code to the active subscription',
  })
  async applyCoupon(
    @CurrentTenant() tenantId: string,
    @Body() dto: ApplyCouponDto,
  ) {
    return this.subscriptionService.applyCoupon(tenantId, dto.code);
  }

  // ─── Invoices ─────────────────────────────────────────────────────────────

  @Get('invoices')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List invoice history (paginated)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  async getInvoices(
    @CurrentTenant() tenantId: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.subscriptionService.getInvoices(
      tenantId,
      page ? parseInt(page, 10) : 1,
      pageSize ? parseInt(pageSize, 10) : 20,
    );
  }

  // ─── Usage ────────────────────────────────────────────────────────────────

  @Get('usage')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get usage vs. plan limits',
    description:
      'Returns current usage for all tracked metrics compared against the plan limits. ' +
      'Includes warning flags at 80% and blocked flags at 100%.',
  })
  async getUsage(@CurrentTenant() tenantId: string) {
    return this.usageMeter.getUsageSummary(tenantId);
  }

  // ─── Stripe Webhook ───────────────────────────────────────────────────────

  @Post('webhook')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiExcludeEndpoint()
  async handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string,
  ) {
    const rawBody = req.rawBody ?? Buffer.from('');
    const event = this.stripeService.constructWebhookEvent(rawBody, signature);
    await this.webhookService.handleEvent(event);
    return { received: true };
  }
}
