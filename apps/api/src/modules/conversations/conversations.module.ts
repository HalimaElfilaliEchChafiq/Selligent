/**
 * ConversationsModule — real-time chat, AI integration, and message persistence.
 *
 * Imports:
 *  - TypeOrmModule: Conversation and Message repositories
 *  - AiModule: AiService for streaming AI responses
 *  - JwtModule: JwtService for manual WebSocket JWT verification
 *    (Passport guards do NOT apply to WebSocket connections)
 *
 * Exports:
 *  - ConversationsService: used by AiService for memory persistence
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { AiModule } from '../ai/ai.module';
import { Tenant } from '../tenants/entities/tenant.entity';
import { WidgetConfig } from '../widget/entities/widget-config.entity';
import { Conversation } from './entities/conversation.entity';
import { Message } from './entities/message.entity';

import { ConversationsService } from './conversations.service';
import { ConversationsController } from './conversations.controller';
import { ConversationsGateway } from './conversations.gateway';

@Module({
  imports: [
    // ── Repositories ─────────────────────────────────────────────────────
    TypeOrmModule.forFeature([Conversation, Message, Tenant, WidgetConfig]),

    // ── AI streaming ─────────────────────────────────────────────────────
    AiModule,

    // ── JWT for manual WS auth ────────────────────────────────────────────
    // Must register here so JwtService is injectable in ConversationsGateway.
    // Uses the same secret as AuthModule.
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret:
          config.get<string>('jwt.accessSecret') ??
          config.get<string>('JWT_ACCESS_SECRET') ??
          '',
        signOptions: { expiresIn: '15m' },
      }),
    }),
  ],
  controllers: [ConversationsController],
  providers: [ConversationsService, ConversationsGateway],
  exports: [ConversationsService],
})
export class ConversationsModule {}
