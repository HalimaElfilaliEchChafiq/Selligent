/**
 * AnalyticsModule — event tracking, metric aggregation, and dashboard API.
 *
 * Features:
 *  - Event ingestion via POST /analytics/events/:type
 *  - BullMQ cron aggregation worker (every 5 minutes)
 *  - Pre-computed metric_snapshots for fast dashboard reads
 *  - Redis-cached dashboard responses (60s real-time, 5min aggregates)
 *  - Time-series snapshot history per metric
 *  - Export endpoints: JSON / CSV / PDF
 *  - SaaS Admin global cross-tenant dashboard
 *  - WebSocket gateway (/analytics) for real-time metric pushes
 *
 * Exports:
 *  - AnalyticsService  (for other modules that need to track events)
 *  - AnalyticsGateway  (for pushing metrics from external services)
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { AnalyticsEvent } from './entities/event.entity';
import { MetricSnapshot } from './entities/metric-snapshot.entity';

import { AnalyticsService } from './analytics.service';
import { AnalyticsGateway } from './analytics.gateway';

import { AnalyticsController } from './analytics.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([AnalyticsEvent, MetricSnapshot]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_ACCESS_SECRET'),
      }),
    }),
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService, AnalyticsGateway],
  exports: [AnalyticsService, AnalyticsGateway],
})
export class AnalyticsModule {}
