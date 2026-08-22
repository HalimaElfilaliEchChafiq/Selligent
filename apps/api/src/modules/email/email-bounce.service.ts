/**
 * EmailBounceService — processes bounce/complaint webhooks, updates prospect status.
 */
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  EmailEvent,
  EmailEventType,
  EmailBounceType,
} from './entities/email-event.entity';
import { Prospect } from '../prospects/entities/prospect.entity';
import {
  EmailSequenceEnrollment,
  EnrollmentStatus,
} from './entities/email-sequence-enrollment.entity';
import {
  EmailConsent,
  ConsentType,
  ConsentSource,
} from './entities/email-consent.entity';
import {
  BounceWebhookDto,
  ComplaintWebhookDto,
} from './dto/bounce-webhook.dto';
import { EventBusService } from '../../events/event-bus.service';

@Injectable()
export class EmailBounceService {
  private readonly logger = new Logger(EmailBounceService.name);

  constructor(
    @InjectRepository(EmailEvent)
    private readonly eventRepo: Repository<EmailEvent>,
    @InjectRepository(Prospect)
    private readonly prospectRepo: Repository<Prospect>,
    @InjectRepository(EmailSequenceEnrollment)
    private readonly enrollmentRepo: Repository<EmailSequenceEnrollment>,
    @InjectRepository(EmailConsent)
    private readonly consentRepo: Repository<EmailConsent>,
    private readonly eventBus: EventBusService,
  ) {}

  /**
   * Process a bounce webhook payload.
   */
  async processBounce(dto: BounceWebhookDto): Promise<void> {
    // Find the prospect by email
    const prospect = await this.prospectRepo.findOne({
      where: { email: dto.recipientEmail },
    });

    const tenantId = prospect?.tenantId ?? 'unknown';

    // Record the bounce event
    const event = this.eventRepo.create({
      tenantId,
      prospectId: prospect?.id ?? null,
      recipientEmail: dto.recipientEmail,
      type: EmailEventType.BOUNCED,
      bounceType: dto.bounceType ?? EmailBounceType.SOFT,
      bounceReason: dto.reason ?? null,
      messageId: dto.messageId ?? null,
      provider: dto.provider ?? null,
    });
    await this.eventRepo.save(event);

    // Route to hard or soft bounce handler
    if (dto.bounceType === EmailBounceType.HARD) {
      await this.handleHardBounce(tenantId, dto.recipientEmail, dto.reason);
    } else {
      await this.handleSoftBounce(tenantId, dto.recipientEmail, dto.reason);
    }

    this.logger.log(
      `Bounce processed — email=${dto.recipientEmail}, type=${dto.bounceType ?? 'soft'}`,
    );
  }

  /**
   * Process a complaint/spam-report webhook payload.
   */
  async processComplaint(dto: ComplaintWebhookDto): Promise<void> {
    const prospect = await this.prospectRepo.findOne({
      where: { email: dto.recipientEmail },
    });

    const tenantId = prospect?.tenantId ?? 'unknown';

    // Record the complaint event
    const event = this.eventRepo.create({
      tenantId,
      prospectId: prospect?.id ?? null,
      recipientEmail: dto.recipientEmail,
      type: EmailEventType.COMPLAINED,
      messageId: dto.messageId ?? null,
      provider: dto.provider ?? null,
      metadata: { feedbackType: dto.feedbackType },
    });
    await this.eventRepo.save(event);

    // Auto-unsubscribe on complaint
    if (prospect) {
      const consent = this.consentRepo.create({
        tenantId,
        prospectId: prospect.id,
        email: dto.recipientEmail,
        consentType: ConsentType.UNSUBSCRIBED,
        source: ConsentSource.COMPLAINT,
        consentedAt: new Date(),
      });
      await this.consentRepo.save(consent);

      // Unenroll from all active sequences
      await this.unenrollFromAllSequences(tenantId, prospect.id, 'complaint');
    }

    this.logger.log(
      `Complaint processed — email=${dto.recipientEmail}, auto-unsubscribed`,
    );
  }

  /**
   * Handle a hard bounce — email is permanently undeliverable.
   */
  private async handleHardBounce(
    tenantId: string,
    recipientEmail: string,
    reason?: string,
  ): Promise<void> {
    // Find and update the prospect
    const prospect = await this.prospectRepo.findOne({
      where: { email: recipientEmail },
    });

    if (prospect) {
      // Mark in metadata that email is invalid
      prospect.metadata = {
        ...prospect.metadata,
        emailBounced: true,
        emailBounceType: 'hard',
        emailBounceReason: reason,
        emailBouncedAt: new Date().toISOString(),
      };
      await this.prospectRepo.save(prospect);

      // Unenroll from all active sequences
      await this.unenrollFromAllSequences(tenantId, prospect.id, 'hard_bounce');
    }

    this.logger.warn(
      `Hard bounce handled — email=${recipientEmail}, prospect updated`,
    );
  }

  /**
   * Handle a soft bounce — email is temporarily undeliverable.
   * After 3 soft bounces, treat as a hard bounce.
   */
  private async handleSoftBounce(
    tenantId: string,
    recipientEmail: string,
    reason?: string,
  ): Promise<void> {
    // Count recent soft bounces for this email
    const softBounceCount = await this.eventRepo.count({
      where: {
        recipientEmail,
        type: EmailEventType.BOUNCED,
        bounceType: EmailBounceType.SOFT,
      },
    });

    if (softBounceCount >= 3) {
      this.logger.warn(
        `3+ soft bounces for ${recipientEmail} — escalating to hard bounce`,
      );
      await this.handleHardBounce(tenantId, recipientEmail, reason);
    }
  }

  /**
   * Get bounce statistics for a tenant.
   */
  async getBounceStats(tenantId: string) {
    const total = await this.eventRepo.count({
      where: { tenantId, type: EmailEventType.BOUNCED },
    });
    const hard = await this.eventRepo.count({
      where: {
        tenantId,
        type: EmailEventType.BOUNCED,
        bounceType: EmailBounceType.HARD,
      },
    });
    const soft = await this.eventRepo.count({
      where: {
        tenantId,
        type: EmailEventType.BOUNCED,
        bounceType: EmailBounceType.SOFT,
      },
    });
    const complaints = await this.eventRepo.count({
      where: { tenantId, type: EmailEventType.COMPLAINED },
    });

    return { total, hard, soft, complaints };
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  private async unenrollFromAllSequences(
    tenantId: string,
    prospectId: string,
    reason: string,
  ): Promise<void> {
    const activeEnrollments = await this.enrollmentRepo.find({
      where: {
        tenantId,
        prospectId,
        status: EnrollmentStatus.ACTIVE,
      },
    });

    for (const enrollment of activeEnrollments) {
      enrollment.status = EnrollmentStatus.EXITED;
      enrollment.exitReason = reason;
      await this.enrollmentRepo.save(enrollment);
    }

    if (activeEnrollments.length > 0) {
      this.logger.log(
        `Unenrolled prospect ${prospectId} from ${activeEnrollments.length} sequences — reason=${reason}`,
      );
    }
  }
}
