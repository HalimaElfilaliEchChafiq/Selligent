/**
 * Integration test application factory.
 *
 * Builds a full NestJS app against a real PostgreSQL database using an
 * isolated `test` schema that is dropped and recreated on each suite run.
 *
 * Prerequisites:
 *   docker compose up -d postgres
 *
 * The DATABASE_NAME is set to `selligent_test` (see .env.test) so test data
 * never touches the dev database.
 *
 * External dependencies mocked:
 *  - OpenAI (embeddings + chat completions)
 *  - AWS S3 (file storage)
 *  - HubSpot / Salesforce connectors
 *  - BullMQ queues (no Redis needed)
 *  - EventBusService (no side-effects)
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { jwtConfig } from '../../config/jwt.config';
import { PassportModule } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';
import { ClsModule } from 'nestjs-cls';
import cookieParser from 'cookie-parser';
import * as path from 'path';

import { TransformInterceptor } from '../../common/interceptors/transform.interceptor';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { AllExceptionsFilter } from '../../common/filters/all-exceptions.filter';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { EventsModule } from '../../events/events.module';

// Feature modules under test
import { AuthModule } from '../../modules/auth/auth.module';
import { ProspectsModule } from '../../modules/prospects/prospects.module';
import { KnowledgeBaseModule } from '../../modules/knowledge-base/knowledge-base.module';
import { CrmSyncModule } from '../../modules/crm-sync/crm-sync.module';
import { UsersModule } from '../../modules/users/users.module';
import { TenantsModule } from '../../modules/tenants/tenants.module';

// Mocks for external services
import {
  mockOpenAiProvider,
  mockS3Client,
  mockHubSpotConnector,
  mockSalesforceConnector,
  makeMockQueue,
} from './mocks';
import { EventBusService } from '../../events/event-bus.service';
import { HubSpotConnector } from '../../modules/crm-sync/connectors/hubspot.connector';
import { SalesforceConnector } from '../../modules/crm-sync/connectors/salesforce.connector';
import { DataNormalizer } from '../../modules/crm-sync/normalizer/data-normalizer';
import { getQueueToken } from '@nestjs/bull';
import { BullExplorer } from '@nestjs/bull/dist/bull.explorer';
import { S3_BUCKET } from '../../modules/storage/storage.service';
import {
  CRM_SYNC_QUEUE,
  CRM_SYNC_DLQ,
} from '../../modules/crm-sync/crm-sync.service';

/** Build and configure the NestJS test application. */
export async function createTestApp(): Promise<{
  app: INestApplication;
  module: TestingModule;
}> {
  // The schema below is dropped on startup: never let that reach a real database
  const databaseName = process.env.DATABASE_NAME ?? 'selligent_test';
  if (!databaseName.endsWith('_test')) {
    throw new Error(
      `Integration tests drop the schema and refuse to run on "${databaseName}"`,
    );
  }

  const module: TestingModule = await Test.createTestingModule({
    imports: [
      // ── Continuation-Local Storage ─────────────────────────────────────────
      ClsModule.forRoot({ global: true, middleware: { mount: true } }),

      // ── Event bus ──────────────────────────────────────────────────────────
      EventsModule,

      // ── Config (load .env.test + named config factories) ──────────────────
      ConfigModule.forRoot({
        isGlobal: true,
        envFilePath: [
          path.resolve(__dirname, '../../../.env.test'),
          path.resolve(__dirname, '../../../../.env.test'),
          '.env.test',
          '.env',
        ],
        load: [jwtConfig],
        ignoreEnvFile: false,
      }),

      // ── PostgreSQL (real DB, isolated test schema, auto-dropped per run) ───
      TypeOrmModule.forRootAsync({
        useFactory: () => ({
          type: 'postgres' as const,
          host: process.env.DATABASE_HOST ?? 'localhost',
          port: Number(process.env.DATABASE_PORT ?? 5432),
          username: process.env.DATABASE_USER ?? 'selligent',
          password: process.env.DATABASE_PASSWORD ?? 'selligent_dev_password',
          database: databaseName,
          // Point TypeORM at all entities via glob — avoids manual list
          entities: [__dirname + '/../../**/*.entity{.ts,.js}'],
          synchronize: true, // Recreate schema from entities on each run
          dropSchema: true, // Wipe and recreate on startup for isolation
          logging: false,
          extra: { max: 5 }, // Small pool for tests
        }),
      }),

      // ── Passport ───────────────────────────────────────────────────────────
      PassportModule.register({ defaultStrategy: 'jwt' }),

      // ── Feature modules ────────────────────────────────────────────────────
      AuthModule,
      UsersModule,
      TenantsModule,
      ProspectsModule,
      KnowledgeBaseModule,
      CrmSyncModule,
    ],
  })
    // Override external services with mocks
    .overrideProvider('OPENAI_CLIENT')
    .useValue(mockOpenAiProvider)
    .overrideProvider('S3_CLIENT')
    .useValue(mockS3Client)
    .overrideProvider(S3_BUCKET)
    .useValue('test-bucket')
    .overrideProvider(HubSpotConnector)
    .useValue(mockHubSpotConnector)
    .overrideProvider(SalesforceConnector)
    .useValue(mockSalesforceConnector)
    .overrideProvider(DataNormalizer)
    .useValue({ normalize: jest.fn() })
    .overrideProvider(EventBusService)
    .useValue({ publish: jest.fn(), on: jest.fn() })
    // ── Mock ALL Bull queues so BullExplorer doesn't crash ────────────────────
    .overrideProvider(BullExplorer)
    .useValue({ onModuleInit: jest.fn(), explore: jest.fn() })
    .overrideProvider(getQueueToken(CRM_SYNC_QUEUE))
    .useValue(makeMockQueue())
    .overrideProvider(getQueueToken(CRM_SYNC_DLQ))
    .useValue(makeMockQueue())
    .overrideProvider(getQueueToken('email'))
    .useValue(makeMockQueue())
    .overrideProvider(getQueueToken('ai-processing'))
    .useValue(makeMockQueue())
    .overrideProvider(getQueueToken('document-processing'))
    .useValue(makeMockQueue())
    .overrideProvider(getQueueToken('notifications'))
    .useValue(makeMockQueue())
    .overrideProvider(getQueueToken('analytics'))
    .useValue(makeMockQueue())
    .overrideProvider(getQueueToken('webhooks'))
    .useValue(makeMockQueue())
    .compile();

  const app = module.createNestApplication();

  // Mirror main.ts setup exactly
  app.use(cookieParser());
  app.setGlobalPrefix('api/v1', {
    exclude: ['health/live', 'health/ready'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const reflector = app.get(Reflector);
  app.useGlobalInterceptors(new TransformInterceptor(reflector));
  app.useGlobalFilters(new AllExceptionsFilter(), new HttpExceptionFilter());

  const jwtGuard = app.get(JwtAuthGuard);
  const permsGuard = app.get(PermissionsGuard);
  app.useGlobalGuards(jwtGuard, permsGuard);

  await app.init();

  return { app, module };
}
