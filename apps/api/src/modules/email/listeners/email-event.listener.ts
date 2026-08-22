/**
 * EmailEventListener — bridges domain events to email sequence auto-enrollment.
 *
 * Listens for prospect lifecycle events and checks for matching active sequences
 * with corresponding triggers, then auto-enrolls the prospect.
 */
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { EventTypes } from '../../../events/event-types';
import {
  EmailSequence,
  EmailSequenceStatus,
  EmailSequenceTrigger,
} from '../entities/email-sequence.entity';
import { EmailSequenceService } from '../email-sequence.service';

@Injectable()
export class EmailEventListener {
  private readonly logger = new Logger(EmailEventListener.name);

  constructor(
    @InjectRepository(EmailSequence)
    private readonly sequenceRepo: Repository<EmailSequence>,
    private readonly sequenceService: EmailSequenceService,
  ) {}

  @OnEvent(EventTypes.PROSPECT.CREATED)
  async handleProspectCreated(payload: {
    tenantId: string;
    prospectId: string;
  }): Promise<void> {
    await this.autoEnroll(
      payload.tenantId,
      payload.prospectId,
      EmailSequenceTrigger.PROSPECT_CREATED,
    );
  }

  @OnEvent(EventTypes.PROSPECT.QUALIFIED)
  async handleProspectQualified(payload: {
    tenantId: string;
    prospectId: string;
  }): Promise<void> {
    await this.autoEnroll(
      payload.tenantId,
      payload.prospectId,
      EmailSequenceTrigger.PROSPECT_QUALIFIED,
    );
  }

  @OnEvent(EventTypes.QUOTE.CREATED)
  async handleQuoteSent(payload: {
    tenantId: string;
    prospectId?: string;
  }): Promise<void> {
    if (payload.prospectId) {
      await this.autoEnroll(
        payload.tenantId,
        payload.prospectId,
        EmailSequenceTrigger.QUOTE_SENT,
      );
    }
  }

  /**
   * Find active sequences with the given trigger and enroll the prospect.
   */
  private async autoEnroll(
    tenantId: string,
    prospectId: string,
    trigger: EmailSequenceTrigger,
  ): Promise<void> {
    try {
      const sequences = await this.sequenceRepo.find({
        where: {
          tenantId,
          status: EmailSequenceStatus.ACTIVE,
          trigger,
        },
      });

      for (const sequence of sequences) {
        try {
          await this.sequenceService.enrollProspect(
            tenantId,
            sequence.id,
            prospectId,
          );
          this.logger.log(
            `Auto-enrolled prospect ${prospectId} in sequence "${sequence.name}" (trigger=${trigger})`,
          );
        } catch (err) {
          // Enrollment may fail if already enrolled — that's OK
          this.logger.debug(
            `Auto-enrollment skipped for prospect ${prospectId} in sequence ${sequence.id}: ${(err as Error).message}`,
          );
        }
      }
    } catch (err) {
      this.logger.error(
        `Auto-enrollment check failed: ${(err as Error).message}`,
      );
    }
  }
}
