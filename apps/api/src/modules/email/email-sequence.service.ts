/**
 * EmailSequenceService — drip campaign builder, prospect enrollment, step scheduling.
 */
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bull';
import { Repository } from 'typeorm';
import { Queue } from 'bull';

import {
  EmailSequence,
  EmailSequenceStatus,
} from './entities/email-sequence.entity';
import {
  EmailSequenceEnrollment,
  EnrollmentStatus,
} from './entities/email-sequence-enrollment.entity';
import { EmailTemplate } from './entities/email-template.entity';
import { EmailEvent, EmailEventType } from './entities/email-event.entity';
import { Prospect } from '../prospects/entities/prospect.entity';
import { CreateEmailSequenceDto } from './dto/create-email-sequence.dto';
import { UpdateEmailSequenceDto } from './dto/update-email-sequence.dto';
import { ListEmailSequencesQueryDto } from './dto/list-email-sequences-query.dto';
import { paginated } from '../../common/dto/api-response.dto';
import { QUEUES } from '../../jobs/jobs.module';
import { EmailTemplateService } from './email-template.service';
import { EmailService } from './email.service';
import { EmailTrackingService } from './email-tracking.service';
import { EmailComplianceService } from './email-compliance.service';
import { EventBusService } from '../../events/event-bus.service';

@Injectable()
export class EmailSequenceService {
  private readonly logger = new Logger(EmailSequenceService.name);

  constructor(
    @InjectRepository(EmailSequence)
    private readonly sequenceRepo: Repository<EmailSequence>,
    @InjectRepository(EmailSequenceEnrollment)
    private readonly enrollmentRepo: Repository<EmailSequenceEnrollment>,
    @InjectRepository(EmailTemplate)
    private readonly templateRepo: Repository<EmailTemplate>,
    @InjectRepository(Prospect)
    private readonly prospectRepo: Repository<Prospect>,
    @InjectRepository(EmailEvent)
    private readonly eventRepo: Repository<EmailEvent>,
    @InjectQueue(QUEUES.EMAIL)
    private readonly emailQueue: Queue,
    private readonly templateService: EmailTemplateService,
    private readonly emailService: EmailService,
    private readonly trackingService: EmailTrackingService,
    private readonly complianceService: EmailComplianceService,
    private readonly eventBus: EventBusService,
  ) {}

  // ───────────────────────────────────────────────────────────────────────────
  // CRUD
  // ───────────────────────────────────────────────────────────────────────────

  async create(
    tenantId: string,
    userId: string,
    dto: CreateEmailSequenceDto,
  ): Promise<EmailSequence> {
    const sequence = this.sequenceRepo.create({
      tenantId,
      createdById: userId,
      name: dto.name,
      description: dto.description ?? null,
      trigger: dto.trigger,
      steps: dto.steps ?? [],
      exitConditions: dto.exitConditions ?? [],
    });

    const saved = await this.sequenceRepo.save(sequence);
    this.logger.log(
      `Sequence created — id=${saved.id}, name="${saved.name}", tenant=${tenantId}`,
    );
    return saved;
  }

  async findAll(tenantId: string, query: ListEmailSequencesQueryDto) {
    const {
      page = 1,
      pageSize = 20,
      sortBy,
      sortOrder,
      status,
      trigger,
    } = query;

    const qb = this.sequenceRepo
      .createQueryBuilder('s')
      .where('s.tenant_id = :tenantId', { tenantId });

    if (status) {
      qb.andWhere('s.status = :status', { status });
    }
    if (trigger) {
      qb.andWhere('s.trigger = :trigger', { trigger });
    }

    const orderField =
      sortBy && ['name', 'createdAt', 'status'].includes(sortBy)
        ? `s.${sortBy}`
        : 's.created_at';
    qb.orderBy(orderField, sortOrder ?? 'DESC');

    const skip = (page - 1) * pageSize;
    qb.skip(skip).take(pageSize);

    const [items, total] = await qb.getManyAndCount();
    return paginated(items, total, page, pageSize);
  }

  async findById(tenantId: string, id: string): Promise<EmailSequence> {
    const sequence = await this.sequenceRepo.findOne({
      where: { id, tenantId },
    });
    if (!sequence) {
      throw new NotFoundException(`Email sequence ${id} not found`);
    }
    return sequence;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateEmailSequenceDto,
  ): Promise<EmailSequence> {
    const sequence = await this.findById(tenantId, id);

    if (
      sequence.status === EmailSequenceStatus.ACTIVE &&
      dto.steps !== undefined
    ) {
      throw new BadRequestException(
        'Cannot modify steps on an active sequence. Pause it first.',
      );
    }

    Object.assign(sequence, dto);
    return this.sequenceRepo.save(sequence);
  }

  async delete(tenantId: string, id: string): Promise<void> {
    const sequence = await this.findById(tenantId, id);
    await this.sequenceRepo.softRemove(sequence);
    this.logger.log(`Sequence deleted — id=${id}, tenant=${tenantId}`);
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Lifecycle
  // ───────────────────────────────────────────────────────────────────────────

  async activate(tenantId: string, id: string): Promise<EmailSequence> {
    const sequence = await this.findById(tenantId, id);

    if (!sequence.steps || sequence.steps.length === 0) {
      throw new BadRequestException('Cannot activate a sequence with no steps');
    }

    // Validate that all template IDs exist
    for (const step of sequence.steps) {
      if (step.templateId) {
        const exists = await this.templateRepo.findOne({
          where: { id: step.templateId, tenantId },
        });
        if (!exists) {
          throw new BadRequestException(
            `Template ${step.templateId} in step ${step.order ?? '?'} not found`,
          );
        }
      }
    }

    sequence.status = EmailSequenceStatus.ACTIVE;
    return this.sequenceRepo.save(sequence);
  }

  async pause(tenantId: string, id: string): Promise<EmailSequence> {
    const sequence = await this.findById(tenantId, id);
    sequence.status = EmailSequenceStatus.PAUSED;
    return this.sequenceRepo.save(sequence);
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Enrollment
  // ───────────────────────────────────────────────────────────────────────────

  async enrollProspect(
    tenantId: string,
    sequenceId: string,
    prospectId: string,
  ): Promise<EmailSequenceEnrollment> {
    const sequence = await this.findById(tenantId, sequenceId);

    if (sequence.status !== EmailSequenceStatus.ACTIVE) {
      throw new BadRequestException(
        'Can only enroll prospects in active sequences',
      );
    }

    if (await this.complianceService.hasOptedOut(tenantId, prospectId)) {
      throw new BadRequestException(
        'This prospect has unsubscribed from emails and cannot be enrolled',
      );
    }

    // Check if already enrolled
    const existing = await this.enrollmentRepo.findOne({
      where: {
        tenantId,
        sequenceId,
        prospectId,
        status: EnrollmentStatus.ACTIVE,
      },
    });
    if (existing) {
      throw new BadRequestException(
        'Prospect is already enrolled in this sequence',
      );
    }

    // Verify prospect exists
    const prospect = await this.prospectRepo.findOne({
      where: { id: prospectId, tenantId },
    });
    if (!prospect) {
      throw new NotFoundException(`Prospect ${prospectId} not found`);
    }

    const enrollment = this.enrollmentRepo.create({
      tenantId,
      sequenceId,
      prospectId,
      currentStep: 0,
      status: EnrollmentStatus.ACTIVE,
      enrolledAt: new Date(),
    });

    const saved = await this.enrollmentRepo.save(enrollment);

    // Update enrollment count
    sequence.totalEnrolled += 1;
    await this.sequenceRepo.save(sequence);

    // Schedule the first step
    await this.scheduleNextStep(saved, sequence);

    this.logger.log(
      `Prospect enrolled — sequence=${sequenceId}, prospect=${prospectId}, tenant=${tenantId}`,
    );

    return saved;
  }

  async unenrollProspect(
    tenantId: string,
    sequenceId: string,
    prospectId: string,
    reason: string,
  ): Promise<void> {
    const enrollment = await this.enrollmentRepo.findOne({
      where: {
        tenantId,
        sequenceId,
        prospectId,
        status: EnrollmentStatus.ACTIVE,
      },
    });

    if (!enrollment) {
      throw new NotFoundException(
        'Active enrollment not found for this prospect and sequence',
      );
    }

    enrollment.status = EnrollmentStatus.EXITED;
    enrollment.exitReason = reason;
    await this.enrollmentRepo.save(enrollment);

    this.logger.log(
      `Prospect unenrolled — sequence=${sequenceId}, prospect=${prospectId}, reason="${reason}"`,
    );
  }

  async getEnrollments(tenantId: string, sequenceId: string) {
    const enrollments = await this.enrollmentRepo.find({
      where: { tenantId, sequenceId },
      order: { enrolledAt: 'DESC' },
    });
    return enrollments;
  }

  async getStats(tenantId: string, sequenceId: string) {
    const sequence = await this.findById(tenantId, sequenceId);

    const totalEnrolled = await this.enrollmentRepo.count({
      where: { tenantId, sequenceId },
    });
    const activeCount = await this.enrollmentRepo.count({
      where: { tenantId, sequenceId, status: EnrollmentStatus.ACTIVE },
    });
    const completedCount = await this.enrollmentRepo.count({
      where: { tenantId, sequenceId, status: EnrollmentStatus.COMPLETED },
    });
    const exitedCount = await this.enrollmentRepo.count({
      where: { tenantId, sequenceId, status: EnrollmentStatus.EXITED },
    });

    // Aggregate email events for this sequence
    const sentCount = await this.eventRepo.count({
      where: { tenantId, sequenceId, type: EmailEventType.SENT },
    });
    const openedCount = await this.eventRepo.count({
      where: { tenantId, sequenceId, type: EmailEventType.OPENED },
    });
    const clickedCount = await this.eventRepo.count({
      where: { tenantId, sequenceId, type: EmailEventType.CLICKED },
    });

    return {
      sequenceId,
      name: sequence.name,
      status: sequence.status,
      totalEnrolled,
      active: activeCount,
      completed: completedCount,
      exited: exitedCount,
      emailsSent: sentCount,
      openRate: sentCount > 0 ? (openedCount / sentCount) * 100 : 0,
      clickRate: sentCount > 0 ? (clickedCount / sentCount) * 100 : 0,
    };
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Step Processing (called by BullMQ processor)
  // ───────────────────────────────────────────────────────────────────────────

  async processStep(enrollmentId: string): Promise<void> {
    const enrollment = await this.enrollmentRepo.findOne({
      where: { id: enrollmentId },
    });

    if (!enrollment || enrollment.status !== EnrollmentStatus.ACTIVE) {
      this.logger.warn(
        `Skipping step for enrollment ${enrollmentId}: not active`,
      );
      return;
    }

    const sequence = await this.sequenceRepo.findOne({
      where: { id: enrollment.sequenceId },
    });
    if (!sequence || sequence.status !== EmailSequenceStatus.ACTIVE) {
      this.logger.warn(
        `Skipping step for enrollment ${enrollmentId}: sequence not active`,
      );
      return;
    }

    const step = sequence.steps[enrollment.currentStep];
    if (!step) {
      // No more steps → mark completed
      enrollment.status = EnrollmentStatus.COMPLETED;
      enrollment.completedAt = new Date();
      await this.enrollmentRepo.save(enrollment);

      sequence.totalCompleted += 1;
      await this.sequenceRepo.save(sequence);

      this.logger.log(`Sequence completed for enrollment ${enrollmentId}`);
      return;
    }

    // Load prospect for email address
    const prospect = await this.prospectRepo.findOne({
      where: { id: enrollment.prospectId },
    });
    if (!prospect?.email) {
      this.logger.warn(
        `Skipping step: prospect ${enrollment.prospectId} has no email`,
      );
      enrollment.status = EnrollmentStatus.EXITED;
      enrollment.exitReason = 'no_email';
      await this.enrollmentRepo.save(enrollment);
      return;
    }

    // Never email someone who unsubscribed
    if (
      await this.complianceService.hasOptedOut(
        enrollment.tenantId,
        enrollment.prospectId,
      )
    ) {
      enrollment.status = EnrollmentStatus.EXITED;
      enrollment.exitReason = 'unsubscribed';
      await this.enrollmentRepo.save(enrollment);
      this.logger.log(
        `Enrollment ${enrollmentId} exited: prospect unsubscribed`,
      );
      return;
    }

    // Render and send the email
    if (step.templateId) {
      const template = await this.templateRepo.findOne({
        where: { id: step.templateId },
      });

      if (template) {
        const variables: Record<string, string> = {
          firstName: prospect.name?.split(' ')[0] ?? '',
          name: prospect.name ?? '',
          email: prospect.email,
          company: prospect.company ?? '',
        };

        const subject = step.subject
          ? this.templateService.renderTemplate(step.subject, variables)
          : this.templateService.renderTemplate(template.subject, variables);

        const rendered = this.templateService.renderTemplate(
          template.htmlContent,
          variables,
        );
        const text = template.textContent
          ? this.templateService.renderTemplate(template.textContent, variables)
          : rendered
              .replace(/<\/(p|div|h[1-6]|li)>|<br\s*\/?>/gi, '\n')
              .replace(/<[^>]*>/g, '')
              .trim();

        const tenant = (await this.prospectRepo.manager.query(
          'SELECT name, default_language AS lang FROM tenants WHERE id = $1',
          [enrollment.tenantId],
        )) as Array<{ name: string; lang: string | null }>;

        // Open pixel + click tracking, then the unsubscribe footer (added
        // after tracking so the unsubscribe link is never redirected)
        const tracked = this.trackingService.injectTracking(
          rendered,
          enrollment.tenantId,
          enrollment.prospectId,
          step.templateId,
          enrollment.sequenceId,
        );
        const html = this.complianceService.injectComplianceFooter(
          tracked,
          enrollment.tenantId,
          enrollment.prospectId,
          prospect.email,
          { companyName: tenant[0]?.name, language: tenant[0]?.lang },
        );

        await this.emailService.sendHtml({
          to: prospect.email,
          subject,
          html,
          text,
          fromName: tenant[0]?.name,
        });

        // Record the sent event
        const event = this.eventRepo.create({
          tenantId: enrollment.tenantId,
          prospectId: enrollment.prospectId,
          templateId: step.templateId,
          sequenceId: enrollment.sequenceId,
          recipientEmail: prospect.email,
          type: EmailEventType.SENT,
          subject,
        });
        await this.eventRepo.save(event);
      }
    }

    // Advance to next step
    enrollment.currentStep += 1;
    enrollment.lastStepSentAt = new Date();
    await this.enrollmentRepo.save(enrollment);

    // Schedule the next step
    await this.scheduleNextStep(enrollment, sequence);
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  private async scheduleNextStep(
    enrollment: EmailSequenceEnrollment,
    sequence: EmailSequence,
  ): Promise<void> {
    const nextStep = sequence.steps[enrollment.currentStep];
    if (!nextStep) {
      return; // No more steps
    }

    // Calculate delay in milliseconds
    const delayMs =
      (nextStep.delayDays ?? 0) * 24 * 60 * 60 * 1000 +
      (nextStep.delayHours ?? 0) * 60 * 60 * 1000;

    const scheduledAt = new Date(Date.now() + delayMs);

    enrollment.nextStepScheduledAt = scheduledAt;
    await this.enrollmentRepo.save(enrollment);

    await this.emailQueue.add(
      'sequence-step',
      { enrollmentId: enrollment.id },
      {
        delay: delayMs > 0 ? delayMs : undefined,
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
      },
    );

    this.logger.debug(
      `Next step scheduled — enrollment=${enrollment.id}, step=${enrollment.currentStep}, at=${scheduledAt.toISOString()}`,
    );
  }
}
