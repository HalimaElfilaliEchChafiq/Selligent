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
 *
 * Placeholder channels (register handlers when implementing):
 *  🔲 whatsapp   — WhatsAppChannelHandler
 *  🔲 facebook   — FacebookChannelHandler
 *  🔲 telegram   — TelegramChannelHandler
 *  🔲 sms        — SmsChannelHandler (Twilio)
 *
 * Exports:
 *  ChannelRouterService — for AI service to call sendReply()
 *  EmailChannelHandler  — for direct email sending from other modules
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';

import { Conversation } from '../conversations/entities/conversation.entity';
import { Message } from '../conversations/entities/message.entity';
import { AiModule } from '../ai/ai.module';

import { EmailChannelHandler } from './email/email-channel.handler';
import { ChannelRouterService } from './channel-router.service';
import { ChannelMessageListener } from './channel-message.listener';
import { ChannelsController } from './channels.controller';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([Conversation, Message]),
    // AiModule provides AiService which ChannelMessageListener uses to
    // generate responses. No circular dependency: AiModule does not import ChannelsModule.
    AiModule,
    // Note: EventEmitterModule is already registered globally by EventsModule
    // in the root AppModule. Do NOT call EventEmitterModule.forRoot() here.
  ],
  controllers: [ChannelsController],
  providers: [
    // ── Active handlers ──────────────────────────────────────────────────────
    EmailChannelHandler,

    // ── Future handlers (uncomment when implementing) ────────────────────────
    // WhatsAppChannelHandler,
    // FacebookChannelHandler,
    // TelegramChannelHandler,
    // SmsChannelHandler,

    // ── Core router ──────────────────────────────────────────────────────────
    ChannelRouterService,

    // ── Event bridge: channel bus → AI → reply ───────────────────────────────
    ChannelMessageListener,
  ],
  exports: [ChannelRouterService, EmailChannelHandler],
})
export class ChannelsModule {}
