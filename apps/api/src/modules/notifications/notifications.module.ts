/**
 * NotificationsModule — multi-channel notification hub.
 *
 * Wires together:
 *  - TypeORM repositories: Notification, NotificationPreference, User
 *  - BullMQ: NOTIFICATIONS queue for async dispatch
 *  - JwtModule: for WebSocket JWT verification in NotificationsGateway
 *  - EmailModule: for email channel dispatch
 *  - Channel dispatchers: email, SMS, WhatsApp, push, in-app
 *  - Services: NotificationsService, NotificationPreferencesService
 *  - BullMQ processor: NotificationsProcessor
 *  - Event listener: NotificationEventListener
 *  - WebSocket gateway: NotificationsGateway (/notifications namespace)
 *  - REST controller: NotificationsController
 *
 * Exports:
 *  - NotificationsService: so other modules can create notifications programmatically
 */
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

// ── Entities ──────────────────────────────────────────────────────────────────
import { Notification } from './entities/notification.entity';
import { NotificationPreference } from './entities/notification-preference.entity';
import { User } from '../users/entities/user.entity';

// ── Services ──────────────────────────────────────────────────────────────────
import { NotificationsService } from './notifications.service';
import { NotificationPreferencesService } from './notification-preferences.service';

// ── Controller ────────────────────────────────────────────────────────────────
import { NotificationsController } from './notifications.controller';

// ── WebSocket Gateway ─────────────────────────────────────────────────────────
import { NotificationsGateway } from './notifications.gateway';

// ── BullMQ Processor ──────────────────────────────────────────────────────────
import { NotificationsProcessor } from './notifications.processor';

// ── Event Listener ────────────────────────────────────────────────────────────
import { NotificationEventListener } from './listeners/notification-event.listener';

// ── Channel Dispatchers ───────────────────────────────────────────────────────
import { EmailDispatcher } from './channels/email.dispatcher';
import { SmsDispatcher } from './channels/sms.dispatcher';
import { WhatsAppDispatcher } from './channels/whatsapp.dispatcher';
import { PushDispatcher } from './channels/push.dispatcher';
import { InAppDispatcher } from './channels/in-app.dispatcher';

// ── External Modules ──────────────────────────────────────────────────────────
import { EmailModule } from '../email/email.module';
import { EventsModule } from '../../events/events.module';
import { QUEUES } from '../../jobs/jobs.module';

@Module({
  imports: [
    // ── Repositories ─────────────────────────────────────────────────────
    TypeOrmModule.forFeature([Notification, NotificationPreference, User]),

    // ── BullMQ queue registration ────────────────────────────────────────
    BullModule.registerQueue({ name: QUEUES.NOTIFICATIONS }),

    // ── JWT for manual WS auth ────────────────────────────────────────────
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

    // ── Email (for email channel dispatch) ────────────────────────────────
    EmailModule,

    // ── Domain event bus (EventBusService) ────────────────────────────────
    EventsModule,
  ],
  controllers: [NotificationsController],
  providers: [
    // Core services
    NotificationsService,
    NotificationPreferencesService,

    // WebSocket gateway
    NotificationsGateway,

    // BullMQ processor
    NotificationsProcessor,

    // Event listener
    NotificationEventListener,

    // Channel dispatchers
    EmailDispatcher,
    SmsDispatcher,
    WhatsAppDispatcher,
    PushDispatcher,
    InAppDispatcher,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
