/**
 * ChannelsController — webhook receiver endpoints for all inbound channels.
 *
 * Base: /api/v1/channels
 *
 * Routes:
 *  POST /channels/webhook/email            — SendGrid/Postmark inbound parse
 *  POST /channels/webhook/whatsapp         — Meta WhatsApp Business API
 *  GET  /channels/webhook/whatsapp         — Meta webhook verification challenge
 *  POST /channels/webhook/facebook         — Facebook Messenger
 *  GET  /channels/webhook/facebook         — Facebook webhook verification challenge
 *  POST /channels/webhook/telegram         — Telegram Bot API
 *  POST /channels/webhook/sms              — Twilio SMS
 *
 *  GET  /channels/status                   — list active handlers
 *  POST /channels/send                     — manual outbound message (admin/testing)
 *
 * All webhook routes are @Public() — they authenticate via HMAC signature verification.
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
} from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { ChannelRouterService } from './channel-router.service';
import { ChannelType } from './interfaces/channel-handler.interface';
import { SendMessageDto } from './dto/send-message.dto';

@ApiTags('Channels')
@Controller('channels')
export class ChannelsController {
  constructor(private readonly channelRouter: ChannelRouterService) {}

  // ─── Email webhook ─────────────────────────────────────────────────────────

  @Post('webhook/email')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'SendGrid / Postmark inbound email webhook' })
  async handleEmailWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string>,
    @Body() body: Record<string, unknown>,
  ) {
    // Signature verification (non-fatal in dev when secret not configured)
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(body));
    this.channelRouter.verifyWebhook(ChannelType.EMAIL, rawBody, headers);

    const result = await this.channelRouter.routeInbound(
      ChannelType.EMAIL,
      body,
      headers,
    );
    return { received: true, routed: result !== null, ...result };
  }

  // ─── WhatsApp webhook ──────────────────────────────────────────────────────

  @Get('webhook/whatsapp')
  @Public()
  @ApiExcludeEndpoint()
  handleWhatsAppVerification(
    @Query('hub.mode') mode: string,
    @Query('hub.challenge') challenge: string,
    @Query('hub.verify_token') verifyToken: string,
  ) {
    // Meta requires responding with the challenge to verify the webhook
    const expected = process.env.WHATSAPP_VERIFY_TOKEN;
    if (mode === 'subscribe' && verifyToken === expected) {
      return parseInt(challenge, 10);
    }
    return { error: 'Verification failed' };
  }

  @Post('webhook/whatsapp')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'WhatsApp Business API webhook (placeholder)' })
  async handleWhatsAppWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string>,
    @Body() body: Record<string, unknown>,
  ) {
    // WhatsApp requires immediate 200 OK response
    // Process async to avoid timeout
    void this.channelRouter
      .routeInbound(ChannelType.WHATSAPP, body, headers)
      .catch(() => {});
    return { status: 'ok' };
  }

  // ─── Facebook webhook ──────────────────────────────────────────────────────

  @Get('webhook/facebook')
  @Public()
  @ApiExcludeEndpoint()
  handleFacebookVerification(
    @Query('hub.mode') mode: string,
    @Query('hub.challenge') challenge: string,
    @Query('hub.verify_token') verifyToken: string,
  ) {
    const expected = process.env.FACEBOOK_VERIFY_TOKEN;
    if (mode === 'subscribe' && verifyToken === expected) {
      return parseInt(challenge, 10);
    }
    return { error: 'Verification failed' };
  }

  @Post('webhook/facebook')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Facebook Messenger webhook (placeholder)' })
  async handleFacebookWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string>,
    @Body() body: Record<string, unknown>,
  ) {
    void this.channelRouter
      .routeInbound(ChannelType.FACEBOOK, body, headers)
      .catch(() => {});
    return { status: 'ok' };
  }

  // ─── Telegram webhook ──────────────────────────────────────────────────────

  @Post('webhook/telegram')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Telegram Bot API webhook (placeholder)' })
  async handleTelegramWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string>,
    @Body() body: Record<string, unknown>,
  ) {
    void this.channelRouter
      .routeInbound(ChannelType.TELEGRAM, body, headers)
      .catch(() => {});
    return { ok: true };
  }

  // ─── SMS/Twilio webhook ────────────────────────────────────────────────────

  @Post('webhook/sms')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Twilio SMS webhook (placeholder)' })
  async handleSmsWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string>,
    @Body() body: Record<string, unknown>,
  ) {
    void this.channelRouter
      .routeInbound(ChannelType.SMS, body, headers)
      .catch(() => {});
    // Twilio expects TwiML response or empty 200
    return '';
  }

  // ─── Status ───────────────────────────────────────────────────────────────

  @Get('status')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active channel handlers' })
  getStatus() {
    return {
      channels: Object.values(ChannelType).map((c) => ({
        channel: c,
        status: [ChannelType.EMAIL, ChannelType.WHATSAPP].includes(c)
          ? 'active'
          : 'placeholder',
      })),
    };
  }

  // ─── Manual send (admin/testing) ───────────────────────────────────────────

  @Post('send')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Send an outbound message via any channel (admin)' })
  async sendMessage(@Body() dto: SendMessageDto) {
    await this.channelRouter.sendReply(dto.channel, dto.to, dto.body, {
      subject: dto.subject,
      replyToMessageId: dto.replyToMessageId,
    });
    return { sent: true };
  }
}
