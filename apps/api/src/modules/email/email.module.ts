/**
 * EmailModule — comprehensive email system with template management, drip campaigns,
 * AI auto-reply, open/click tracking, bounce handling, and CAN-SPAM/GDPR compliance.
 *
 * Sub-systems:
 *  - EmailService:            SMTP transport (nodemailer → Mailpit in dev)
 *  - EmailTemplateService:    CRUD, preview, test send, Handlebars rendering
 *  - EmailSequenceService:    Drip campaign builder, prospect enrollment
 *  - EmailTrackingService:    Tracking pixel + click redirect links
 *  - EmailBounceService:      Bounce/complaint webhook processing
 *  - EmailAiReplyService:     AI-powered auto-reply draft generation
 *  - EmailComplianceService:  Unsubscribe links, consent audit, SPF/DKIM/DMARC check
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';

import { QUEUES } from '../../jobs/jobs.module';
import { AiModule } from '../ai/ai.module';
import { EventsModule } from '../../events/events.module';

// ── Entities ──────────────────────────────────────────────────────────────────
import { EmailTemplate } from './entities/email-template.entity';
import { EmailSequence } from './entities/email-sequence.entity';
import { EmailEvent } from './entities/email-event.entity';
import { EmailConsent } from './entities/email-consent.entity';
import { EmailSequenceEnrollment } from './entities/email-sequence-enrollment.entity';
import { Prospect } from '../prospects/entities/prospect.entity';

// ── Services ──────────────────────────────────────────────────────────────────
import { EmailService } from './email.service';
import { EmailTemplateService } from './email-template.service';
import { EmailSequenceService } from './email-sequence.service';
import { EmailTrackingService } from './email-tracking.service';
import { EmailBounceService } from './email-bounce.service';
import { EmailAiReplyService } from './email-ai-reply.service';
import { EmailComplianceService } from './email-compliance.service';

// ── Processors ────────────────────────────────────────────────────────────────
import { EmailSequenceProcessor } from './processors/email-sequence.processor';
import { EmailSendProcessor } from './processors/email-send.processor';
import { EmailAiReplyProcessor } from './processors/email-ai-reply.processor';

// ── Controllers ───────────────────────────────────────────────────────────────
import { EmailTemplatesController } from './controllers/email-templates.controller';
import { EmailSequencesController } from './controllers/email-sequences.controller';
import { EmailTrackingController } from './controllers/email-tracking.controller';
import { EmailWebhooksController } from './controllers/email-webhooks.controller';
import { EmailComplianceController } from './controllers/email-compliance.controller';

// ── Event Listeners ───────────────────────────────────────────────────────────
import { EmailEventListener } from './listeners/email-event.listener';

@Module({
  imports: [
    // Entity repositories
    TypeOrmModule.forFeature([
      EmailTemplate,
      EmailSequence,
      EmailEvent,
      EmailConsent,
      EmailSequenceEnrollment,
      Prospect,
    ]),

    // BullMQ email queue
    BullModule.registerQueue({ name: QUEUES.EMAIL }),

    // AI module for email auto-reply (exports ModelRouterService)
    AiModule,

    // Event bus — required by EmailSequenceService for domain events
    EventsModule,
  ],
  controllers: [
    EmailTemplatesController,
    EmailSequencesController,
    EmailTrackingController,
    EmailWebhooksController,
    EmailComplianceController,
  ],
  providers: [
    // ── Core services ───────────────────────────────────────────────────
    EmailService,
    EmailTemplateService,
    EmailSequenceService,
    EmailTrackingService,
    EmailBounceService,
    EmailAiReplyService,
    EmailComplianceService,

    // ── BullMQ processors ───────────────────────────────────────────────
    EmailSequenceProcessor,
    EmailSendProcessor,
    EmailAiReplyProcessor,

    // ── Event listeners ─────────────────────────────────────────────────
    EmailEventListener,
  ],
  exports: [
    EmailService,
    EmailTemplateService,
    EmailTrackingService,
    EmailComplianceService,
  ],
})
export class EmailModule {}
