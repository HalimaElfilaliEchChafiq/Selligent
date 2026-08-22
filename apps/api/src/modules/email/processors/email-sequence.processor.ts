/**
 * Email sequence step processor — executes scheduled drip campaign steps.
 */
import { Process, Processor } from '@nestjs/bull';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bull';
import { QUEUES } from '../../../jobs/jobs.module';
import { EmailSequenceService } from '../email-sequence.service';

interface SequenceStepJobData {
  enrollmentId: string;
}

@Injectable()
@Processor(QUEUES.EMAIL)
export class EmailSequenceProcessor {
  private readonly logger = new Logger(EmailSequenceProcessor.name);

  constructor(private readonly sequenceService: EmailSequenceService) {}

  @Process('sequence-step')
  async handleSequenceStep(job: Job<SequenceStepJobData>): Promise<void> {
    const { enrollmentId } = job.data;
    this.logger.debug(`Processing sequence step — enrollment=${enrollmentId}`);

    try {
      await this.sequenceService.processStep(enrollmentId);
      this.logger.log(`Sequence step completed — enrollment=${enrollmentId}`);
    } catch (err) {
      this.logger.error(
        `Sequence step failed — enrollment=${enrollmentId}: ${(err as Error).message}`,
        (err as Error).stack,
      );
      throw err; // Re-throw for BullMQ retry
    }
  }
}
