/**
 * Jobs module.
 * Configures BullMQ queues for background job processing.
 * Each feature module registers its own queue processors against these queue names.
 */
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { ConfigModule, ConfigService } from '@nestjs/config';

/** Centralized queue name constants — import these instead of using raw strings */
export const QUEUES = {
  EMAIL: 'email',
  AI_PROCESSING: 'ai-processing',
  CRM_SYNC: 'crm-sync',
  CRM_SYNC_DLQ: 'crm-sync:dlq',
  DOCUMENT_PROCESSING: 'document-processing',
  NOTIFICATIONS: 'notifications',
  ANALYTICS: 'analytics',
  WEBHOOKS: 'webhooks',
} as const;

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        redis: {
          host: config.get<string>('redis.host', 'localhost'),
          port: config.get<number>('redis.port', 6379),
          password: config.get<string>('redis.password') || undefined,
        },
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 1000,
          },
          removeOnComplete: 100,
          removeOnFail: 500,
        },
      }),
    }),
    // Register all queues so they are available across the application
    BullModule.registerQueue(
      { name: QUEUES.EMAIL },
      { name: QUEUES.AI_PROCESSING },
      { name: QUEUES.CRM_SYNC },
      { name: QUEUES.CRM_SYNC_DLQ },
      { name: QUEUES.DOCUMENT_PROCESSING },
      { name: QUEUES.NOTIFICATIONS },
      { name: QUEUES.ANALYTICS },
      { name: QUEUES.WEBHOOKS },
    ),
  ],
  exports: [BullModule],
})
export class JobsModule {}
