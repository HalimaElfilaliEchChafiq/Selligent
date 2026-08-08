/**
 * ProspectsModule — prospect management with CRUD, AI scoring,
 * deduplication, CSV import/export, and GDPR anonymization.
 *
 * Imports:
 *  - TypeOrmModule: Prospect, ProspectNote, and related entity repositories
 *    (Conversation, Quote, Appointment, Activity) for timeline aggregation
 *  - EventsModule: EventBusService for publishing domain events
 *
 * Exports:
 *  - ProspectsService: used by other modules (Conversations, CRM) for prospect lookups
 *  - AiScoreService: allows external modules to trigger score recalculation
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Prospect } from './entities/prospect.entity';
import { ProspectNote } from './entities/prospect-note.entity';
import { Conversation } from '../conversations/entities/conversation.entity';
import { Quote } from '../quotes/entities/quote.entity';
import { Appointment } from '../calendar/entities/appointment.entity';
import { Activity } from '../crm/entities/activity.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import { EventsModule } from '../../events/events.module';

import { ProspectsController } from './prospects.controller';
import { ProspectsService } from './prospects.service';
import { AiScoreService } from './ai-score.service';
import { CsvService } from './csv.service';

@Module({
  imports: [
    // ── Repositories ─────────────────────────────────────────────────────
    TypeOrmModule.forFeature([
      Prospect,
      ProspectNote,
      Conversation,
      Quote,
      Appointment,
      Activity,
      AuditLog,
    ]),

    // ── Event bus ────────────────────────────────────────────────────────
    EventsModule,
  ],
  controllers: [ProspectsController],
  providers: [ProspectsService, AiScoreService, CsvService],
  exports: [ProspectsService, AiScoreService],
})
export class ProspectsModule {}
