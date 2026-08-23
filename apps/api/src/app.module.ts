/**
 * Root application module.
 * Imports all feature modules and applies global middleware.
 *
 * Global guards are registered here via APP_GUARD (DI-aware, runs on every route):
 *  - JwtAuthGuard:      Requires valid JWT unless route is marked @Public()
 *  - PermissionsGuard:  Checks @Permissions() metadata against user's role permissions
 */
import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ClsModule } from 'nestjs-cls';
import { ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';

// Config
import { validationSchema } from './config/validation-schema';
import { databaseConfig } from './config/database.config';
import { redisConfig } from './config/redis.config';
import { s3Config } from './config/s3.config';
import { jwtConfig } from './config/jwt.config';

// Infrastructure
import { DatabaseModule } from './database/database.module';
import { EventsModule } from './events/events.module';
import { JobsModule } from './jobs/jobs.module';

// Middleware
import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware';
import { RequestLoggerMiddleware } from './common/middleware/request-logger.middleware';
import { TenantResolverMiddleware } from './common/middleware/tenant-resolver.middleware';

// Global guards
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';

// Core modules
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { UsersModule } from './modules/users/users.module';

// Feature modules (placeholders — will be implemented in later steps)
import { ProspectsModule } from './modules/prospects/prospects.module';
import { CrmModule } from './modules/crm/crm.module';
import { CrmSyncModule } from './modules/crm-sync/crm-sync.module';
import { KnowledgeBaseModule } from './modules/knowledge-base/knowledge-base.module';
import { AiModule } from './modules/ai/ai.module';
import { ConversationsModule } from './modules/conversations/conversations.module';
import { ChannelsModule } from './modules/channels/channels.module';
import { VoiceModule } from './modules/voice/voice.module';
import { CalendarModule } from './modules/calendar/calendar.module';
import { QuotesModule } from './modules/quotes/quotes.module';
import { ProductsModule } from './modules/products/products.module';
import { EmailModule } from './modules/email/email.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { WidgetModule } from './modules/widget/widget.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { StorageModule } from './modules/storage/storage.module';
import { AdminModule } from './modules/admin/admin.module';
import { MetricsModule } from './modules/metrics/metrics.module';
import { GdprModule } from './modules/gdpr/gdpr.module';
import { MetricsInterceptor } from './common/interceptors/metrics.interceptor';

@Module({
  imports: [
    // ── Config (global, fail-fast Joi validation) ──────────────────────────
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        `${process.cwd()}/../../.env.local`,
        `${process.cwd()}/../../.env`,
        '.env.local',
        '.env',
      ],
      load: [databaseConfig, redisConfig, s3Config, jwtConfig],
      validationSchema,
      validationOptions: { abortEarly: true },
    }),

    // ── Rate limiting (category-aware — override per controller with @Throttle()) ─
    // auth:        20 req/min   (prevents brute-force)
    // ai/chat:     30 req/min   (LLM cost control)
    // widget:      60 req/min   (public traffic)
    // upload:      10 req/min   (large file processing)
    // general API: 200 req/min  (normal dashboard usage)
    ThrottlerModule.forRoot([
      { name: 'auth', ttl: 60_000, limit: 20 },
      { name: 'ai', ttl: 60_000, limit: 30 },
      { name: 'widget', ttl: 60_000, limit: 60 },
      { name: 'upload', ttl: 60_000, limit: 10 },
      { name: 'default', ttl: 60_000, limit: 200 },
    ]),

    // ── Continuation-Local Storage (tenant context propagation) ─────────────
    ClsModule.forRoot({
      global: true,
      middleware: {
        // We mount the CLS context manually in TenantResolverMiddleware
        // so we have full control over when tenantId is set.
        mount: false,
      },
    }),

    // ── Infrastructure ─────────────────────────────────────────────────────
    DatabaseModule,
    EventsModule,
    JobsModule,
    ScheduleModule.forRoot(),

    // ── Core feature modules ───────────────────────────────────────────────
    HealthModule,
    AuthModule,
    TenantsModule,
    UsersModule,

    // ── Business feature modules (placeholder stubs) ───────────────────────
    ProspectsModule,
    CrmModule,
    CrmSyncModule,
    KnowledgeBaseModule,
    AiModule,
    ConversationsModule,
    ChannelsModule,
    VoiceModule,
    CalendarModule,
    QuotesModule,
    ProductsModule,
    EmailModule,
    PaymentsModule,
    AnalyticsModule,
    NotificationsModule,
    WidgetModule,
    WebhooksModule,
    StorageModule,
    AdminModule,
    MetricsModule,
    GdprModule,
  ],
  providers: [
    // ── Global guards (DI-aware — run on every route after middleware) ────────
    // Order matters: JwtAuthGuard runs first to populate request.user,
    // then PermissionsGuard checks the resolved permissions.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    // ── Global interceptors (DI-aware) ────────────────────────────────
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Apply to all routes in order
    consumer
      .apply(
        CorrelationIdMiddleware,
        RequestLoggerMiddleware,
        TenantResolverMiddleware,
      )
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
