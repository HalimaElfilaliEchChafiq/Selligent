/**
 * ChannelsModule — multi-channel communication infrastructure.
 *
 * Architecture:
 *  ChannelHandler (per channel) → ChannelRouterService → ConversationService → AI
 *
 *  Inbound flow:
 *   Webhook → ChannelsController → ChannelRouterService.routeInbound()
 *     → emits 'channel.message.received'
 *     → ChannelMessageListener → AiService.processMessage()
 *     → ChannelRouterService.sendReply() → ChannelHandler.sendOutbound()
 *
 * Active channels:
 *  ✅ email      — EmailChannelHandler (SMTP/SendGrid/Postmark)
 *  ✅ whatsapp   — WhatsAppChannelHandler (Meta Cloud API v17.0)
 *
 * Placeholder channels (register handlers when implementing):
 *  🔲 facebook   — FacebookChannelHandler
 *  🔲 telegram   — TelegramChannelHandler
 *  🔲 sms        — SmsChannelHandler (Twilio)
 *
 * Exports:
 *  ChannelRouterService    — for AI service to call sendReply()
 *  EmailChannelHandler     — for direct email sending from other modules
 *  WhatsAppService         — for direct WhatsApp messaging from other modules
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { BullModule } from '@nestjs/bull';

import { Conversation } from '../conversations/entities/conversation.entity';
import { Message } from '../conversations/entities/message.entity';
import { AiModule } from '../ai/ai.module';
import { QUEUES } from '../../jobs/jobs.module';

import { EmailChannelHandler } from './email/email-channel.handler';
import { WhatsAppChannelHandler } from './whatsapp/whatsapp-channel.handler';
import { WhatsAppService } from './whatsapp/whatsapp.service';
import { WhatsAppTemplateService } from './whatsapp/whatsapp-template.service';
import { WhatsAppTemplate } from './whatsapp/entities/whatsapp-template.entity';
import { WhatsAppController } from './whatsapp/whatsapp.controller';
import { ChannelRouterService } from './channel-router.service';
import { ChannelMessageListener } from './channel-message.listener';
import { ChannelsController } from './channels.controller';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([Conversation, Message, WhatsAppTemplate]),
    // AiModule provides AiService which ChannelMessageListener uses to
    // generate responses. No circular dependency: AiModule does not import ChannelsModule.
    AiModule,
    // BullMQ queue for WhatsApp follow-up scheduling
    BullModule.registerQueue({ name: QUEUES.WEBHOOKS }),
    // Note: EventEmitterModule is already registered globally by EventsModule
    // in the root AppModule. Do NOT call EventEmitterModule.forRoot() here.
  ],
  controllers: [ChannelsController, WhatsAppController],
  providers: [
    // ── Active handlers ──────────────────────────────────────────────────────
    EmailChannelHandler,
    WhatsAppChannelHandler,

    // ── WhatsApp services ────────────────────────────────────────────────────
    WhatsAppService,
    WhatsAppTemplateService,

    // ── Future handlers (uncomment when implementing) ────────────────────────
    // FacebookChannelHandler,
    // TelegramChannelHandler,
    // SmsChannelHandler,

    // ── Core router ──────────────────────────────────────────────────────────
    ChannelRouterService,

    // ── Event bridge: channel bus → AI → reply ───────────────────────────────
    ChannelMessageListener,
  ],
  exports: [ChannelRouterService, EmailChannelHandler, WhatsAppService],
})
export class ChannelsModule {}
