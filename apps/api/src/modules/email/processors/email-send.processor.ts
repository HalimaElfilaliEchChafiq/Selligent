/**
 * General email send processor — renders, tracks, and sends emails.
 */
import { Process, Processor } from '@nestjs/bull';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bull';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QUEUES } from '../../../jobs/jobs.module';
import { EmailService } from '../email.service';
import { EmailTrackingService } from '../email-tracking.service';
import { EmailComplianceService } from '../email-compliance.service';
import { EmailEvent, EmailEventType } from '../entities/email-event.entity';

interface SendEmailJobData {
  tenantId: string;
  prospectId?: string;
  recipientEmail: string;
  subject: string;
  html: string;
  text?: string;
  templateId?: string;
  sequenceId?: string;
  enableTracking?: boolean;
  enableCompliance?: boolean;
}

@Injectable()
@Processor(QUEUES.EMAIL)
export class EmailSendProcessor {
  private readonly logger = new Logger(EmailSendProcessor.name);

  constructor(
    private readonly emailService: EmailService,
    private readonly trackingService: EmailTrackingService,
    private readonly complianceService: EmailComplianceService,
    @InjectRepository(EmailEvent)
    private readonly eventRepo: Repository<EmailEvent>,
  ) {}

  @Process('send-email')
  async handleSendEmail(job: Job<SendEmailJobData>): Promise<void> {
    const {
      tenantId,
      prospectId,
      recipientEmail,
      subject,
      templateId,
      sequenceId,
      enableTracking = true,
      enableCompliance = true,
    } = job.data;
    const { text } = job.data;
    let { html } = job.data;

    this.logger.debug(
      `Processing send-email — to=${recipientEmail}, subject="${subject}"`,
    );

    try {
      // Inject tracking pixel and tracked links
      if (enableTracking && prospectId) {
        html = this.trackingService.injectTracking(
          html,
          tenantId,
          prospectId,
          templateId,
          sequenceId,
        );
      }

      // Inject CAN-SPAM compliance footer
      if (enableCompliance && prospectId) {
        html = this.complianceService.injectComplianceFooter(
          html,
          tenantId,
          prospectId,
          recipientEmail,
        );
      }

      // Send the email
      await this.emailService.sendNotification(
        recipientEmail,
        subject,
        text ?? html.replace(/<[^>]*>/g, ''),
      );

      // Record sent event
      const event = this.eventRepo.create({
        tenantId,
        prospectId: prospectId ?? null,
        templateId: templateId ?? null,
        sequenceId: sequenceId ?? null,
        recipientEmail,
        type: EmailEventType.SENT,
        subject,
      });
      await this.eventRepo.save(event);

      this.logger.log(
        `Email sent — to=${recipientEmail}, subject="${subject}"`,
      );
    } catch (err) {
      this.logger.error(
        `Email send failed — to=${recipientEmail}: ${(err as Error).message}`,
        (err as Error).stack,
      );
      throw err;
    }
  }
}
