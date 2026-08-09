/**
 * CrmSyncModule — full CRM synchronization system.
 *
 * Features:
 *  - HubSpot + Salesforce OAuth connectors
 *  - BullMQ async sync with 6-retry exponential backoff (1s→32s)
 *  - Dead letter queue (crm-sync:dlq)
 *  - 5-minute cron scheduler for all active connections
 *  - Bidirectional contact sync with last-write-wins conflict resolution
 *  - Field mapping configuration per tenant
 *  - AES-256-GCM token encryption at rest
 *  - Sync status dashboard API
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { ScheduleModule } from '@nestjs/schedule';
import { ConfigModule } from '@nestjs/config';

import { CrmConnection } from './entities/crm-connection.entity';
import { FieldMapping } from './entities/field-mapping.entity';
import { SyncLog } from './entities/sync-log.entity';

import { HubSpotConnector } from './connectors/hubspot.connector';
import { SalesforceConnector } from './connectors/salesforce.connector';
import {
  CrmSyncService,
  CRM_SYNC_QUEUE,
  CRM_SYNC_DLQ,
} from './crm-sync.service';
import { CrmSyncProcessor } from './crm-sync.processor';
import { CrmSyncController } from './crm-sync.controller';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([CrmConnection, FieldMapping, SyncLog]),
    ScheduleModule.forRoot(),
    BullModule.registerQueue(
      {
        name: CRM_SYNC_QUEUE,
        defaultJobOptions: {
          attempts: 6,
          backoff: { type: 'exponential', delay: 1000 },
          removeOnComplete: 50,
          removeOnFail: false,
        },
      },
      {
        name: CRM_SYNC_DLQ,
        defaultJobOptions: {
          attempts: 1,
          removeOnComplete: false,
          removeOnFail: false,
        },
      },
    ),
  ],
  controllers: [CrmSyncController],
  providers: [
    CrmSyncService,
    CrmSyncProcessor,
    HubSpotConnector,
    SalesforceConnector,
  ],
  exports: [CrmSyncService],
})
export class CrmSyncModule {}
