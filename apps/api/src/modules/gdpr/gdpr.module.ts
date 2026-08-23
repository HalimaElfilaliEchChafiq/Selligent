/**
 * GDPR Module — data export, erasure, consent tracking, and retention.
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { GdprController } from './gdpr.controller';
import { GdprService } from './gdpr.service';
import { RetentionJob } from './jobs/retention.job';
import { Prospect } from '../prospects/entities/prospect.entity';
import { Tenant } from '../tenants/entities/tenant.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Prospect, Tenant]),
    ScheduleModule.forRoot(),
  ],
  controllers: [GdprController],
  providers: [GdprService, RetentionJob],
  exports: [GdprService],
})
export class GdprModule {}
