/**
 * TypeORM DataSource — used exclusively by the TypeORM CLI.
 *
 * This file is NOT imported by the NestJS runtime (which uses DatabaseModule
 * with autoLoadEntities). It exists so that the CLI scripts in package.json
 * (migration:generate, migration:run, migration:revert) have a concrete
 * DataSource to target via the `-d` flag.
 *
 * Usage (from apps/api):
 *   pnpm migration:generate src/database/migrations/<MigrationName>
 *   pnpm migration:run
 *   pnpm migration:revert
 */
import 'reflect-metadata';
import * as dotenv from 'dotenv';
import { resolve } from 'path';
import { DataSource } from 'typeorm';

// ── Entities ────────────────────────────────────────────────────────────────
// admin
import { Plan } from '../modules/admin/entities/plan.entity';
import { ApiKey } from '../modules/admin/entities/api-key.entity';
// analytics
import { AnalyticsEvent } from '../modules/analytics/entities/event.entity';
import { MetricSnapshot } from '../modules/analytics/entities/metric-snapshot.entity';
// auth
import { RefreshToken } from '../modules/auth/entities/refresh-token.entity';
// calendar
import { Appointment } from '../modules/calendar/entities/appointment.entity';
import { CalendarConnection } from '../modules/calendar/entities/calendar-connection.entity';
// conversations
import { Conversation } from '../modules/conversations/entities/conversation.entity';
import { Message } from '../modules/conversations/entities/message.entity';
// crm
import { Activity } from '../modules/crm/entities/activity.entity';
import { Opportunity } from '../modules/crm/entities/opportunity.entity';
import { PipelineStage } from '../modules/crm/entities/pipeline-stage.entity';
import { Task } from '../modules/crm/entities/task.entity';
// crm-sync
import { CrmConnection } from '../modules/crm-sync/entities/crm-connection.entity';
import { FieldMapping } from '../modules/crm-sync/entities/field-mapping.entity';
import { SyncLog } from '../modules/crm-sync/entities/sync-log.entity';
// email
import { EmailEvent } from '../modules/email/entities/email-event.entity';
import { EmailSequence } from '../modules/email/entities/email-sequence.entity';
import { EmailTemplate } from '../modules/email/entities/email-template.entity';
// knowledge-base
import { Document } from '../modules/knowledge-base/entities/document.entity';
import { DocumentChunk } from '../modules/knowledge-base/entities/document-chunk.entity';
// notifications
import { Notification } from '../modules/notifications/entities/notification.entity';
import { NotificationPreference } from '../modules/notifications/entities/notification-preference.entity';
// payments
import { Coupon } from '../modules/payments/entities/coupon.entity';
import { Invoice } from '../modules/payments/entities/invoice.entity';
import { Subscription } from '../modules/payments/entities/subscription.entity';
// products
import { Category } from '../modules/products/entities/category.entity';
import { Product } from '../modules/products/entities/product.entity';
// prospects
import { Prospect } from '../modules/prospects/entities/prospect.entity';
import { ProspectNote } from '../modules/prospects/entities/prospect-note.entity';
// quotes
import { Quote } from '../modules/quotes/entities/quote.entity';
import { QuoteLineItem } from '../modules/quotes/entities/quote-line-item.entity';
// tenants
import { Tenant } from '../modules/tenants/entities/tenant.entity';
// users
import { User } from '../modules/users/entities/user.entity';
// webhooks
import { WebhookDelivery } from '../modules/webhooks/entities/webhook-delivery.entity';
import { WebhookEndpoint } from '../modules/webhooks/entities/webhook-endpoint.entity';
// widget
import { Visitor } from '../modules/widget/entities/visitor.entity';
import { WidgetConfig } from '../modules/widget/entities/widget-config.entity';
// common
import { AuditLog } from '../common/entities/audit-log.entity';

// missing from the original list (added so the CLI sees every entity)
import { WhatsAppTemplate } from '../modules/channels/whatsapp/entities/whatsapp-template.entity';
import { ExchangeRate } from '../modules/crm/entities/exchange-rate.entity';
import { EmailConsent } from '../modules/email/entities/email-consent.entity';
import { EmailSequenceEnrollment } from '../modules/email/entities/email-sequence-enrollment.entity';
import { UsageRecord } from '../modules/payments/entities/usage-record.entity';
import { ProductPromotion } from '../modules/products/entities/product-promotion.entity';
import { CallRecording } from '../modules/voice/entities/call-recording.entity';

// ── Load .env ───────────────────────────────────────────────────────────────
// Resolve the monorepo-root .env first, then the local one as a fallback.

dotenv.config({ path: resolve(__dirname, '../../../../.env') });

dotenv.config({ path: resolve(__dirname, '../../.env') });

// ── DataSource ───────────────────────────────────────────────────────────────
export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST || 'localhost',
  port: parseInt(process.env.DATABASE_PORT || '5432', 10),
  username: process.env.DATABASE_USERNAME || 'selligent',
  password: process.env.DATABASE_PASSWORD || '',
  database: process.env.DATABASE_NAME || 'selligent_dev',

  // Explicit entity list — ensures the CLI always has the full schema.
  entities: [
    // admin
    Plan,
    ApiKey,
    // analytics
    AnalyticsEvent,
    MetricSnapshot,
    // auth
    RefreshToken,
    // calendar
    Appointment,
    CalendarConnection,
    // conversations
    Conversation,
    Message,
    // crm
    Activity,
    Opportunity,
    PipelineStage,
    Task,
    // crm-sync
    CrmConnection,
    FieldMapping,
    SyncLog,
    // email
    EmailEvent,
    EmailSequence,
    EmailTemplate,
    // knowledge-base
    Document,
    DocumentChunk,
    // notifications
    Notification,
    NotificationPreference,
    // payments
    Coupon,
    Invoice,
    Subscription,
    // products
    Category,
    Product,
    // prospects
    Prospect,
    ProspectNote,
    // quotes
    Quote,
    QuoteLineItem,
    // tenants
    Tenant,
    // users
    User,
    // webhooks
    WebhookDelivery,
    WebhookEndpoint,
    // widget
    Visitor,
    WidgetConfig,
    // common
    AuditLog,
    // added
    WhatsAppTemplate,
    ExchangeRate,
    EmailConsent,
    EmailSequenceEnrollment,
    UsageRecord,
    ProductPromotion,
    CallRecording,
  ],

  migrations: [resolve(__dirname, '../database/migrations/**/*.{ts,js}')],
  migrationsTableName: 'typeorm_migrations',

  // Never auto-synchronise from the CLI — always generate explicit migrations.
  synchronize: false,
  logging: true,

  ssl:
    process.env.NODE_ENV === 'production'
      ? { rejectUnauthorized: false }
      : false,
});
