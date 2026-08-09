/**
 * CRM module — handles opportunities, pipeline stages, tasks, and activities.
 *
 * Entities:
 *  - Opportunity       (with pipeline stage, prospect, assigned user)
 *  - PipelineStage     (configurable per tenant, with probability & terminal flags)
 *  - Task              (with priority, due-date overdue detection, opportunity link)
 *  - Activity          (call/email/meeting/note timeline linked to prospect + opportunity)
 *  - ExchangeRate      (tenant-managed FX rates for multi-currency analytics)
 *
 * Services exported for use by other modules:
 *  - OpportunitiesService
 *  - TasksService
 *  - ActivitiesService
 *  - CurrencyService   (so other modules can convert values)
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Opportunity } from './entities/opportunity.entity';
import { PipelineStage } from './entities/pipeline-stage.entity';
import { Task } from './entities/task.entity';
import { Activity } from './entities/activity.entity';
import { ExchangeRate } from './entities/exchange-rate.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import { Tenant } from '../tenants/entities/tenant.entity';

import { OpportunitiesService } from './opportunities.service';
import { PipelineStagesService } from './pipeline-stages.service';
import { TasksService } from './tasks.service';
import { ActivitiesService } from './activities.service';
import { PipelineAnalyticsService } from './pipeline-analytics.service';
import { CurrencyService } from './currency.service';
import { ExchangeRatesService } from './exchange-rates.service';

import { OpportunitiesController } from './opportunities.controller';
import { PipelineController } from './pipeline.controller';
import { TasksController } from './tasks.controller';
import { ActivitiesController } from './activities.controller';
import { ExchangeRatesController } from './exchange-rates.controller';

import { EventsModule } from '../../events/events.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Opportunity,
      PipelineStage,
      Task,
      Activity,
      ExchangeRate,
      AuditLog,
      Tenant,
    ]),
    EventsModule,
  ],
  controllers: [
    OpportunitiesController,
    PipelineController,
    TasksController,
    ActivitiesController,
    ExchangeRatesController,
  ],
  providers: [
    OpportunitiesService,
    PipelineStagesService,
    TasksService,
    ActivitiesService,
    PipelineAnalyticsService,
    CurrencyService,
    ExchangeRatesService,
  ],
  exports: [
    OpportunitiesService,
    TasksService,
    ActivitiesService,
    CurrencyService,
  ],
})
export class CrmModule {}
