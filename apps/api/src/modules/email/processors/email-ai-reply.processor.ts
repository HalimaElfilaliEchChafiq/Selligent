/**
 * AI reply processor — generates AI-powered email replies for incoming emails.
 */
import { Process, Processor } from '@nestjs/bull';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bull';
import { QUEUES } from '../../../jobs/jobs.module';
import { EmailAiReplyService, IncomingEmail } from '../email-ai-reply.service';

interface AiReplyJobData {
  tenantId: string;
  incoming: IncomingEmail;
}

@Injectable()
@Processor(QUEUES.EMAIL)
export class EmailAiReplyProcessor {
  private readonly logger = new Logger(EmailAiReplyProcessor.name);

  constructor(private readonly aiReplyService: EmailAiReplyService) {}

  @Process('ai-reply')
  async handleAiReply(job: Job<AiReplyJobData>): Promise<void> {
    const { tenantId, incoming } = job.data;
    this.logger.debug(
      `Processing AI reply — from=${incoming.from}, subject="${incoming.subject}"`,
    );

    try {
      const draft = await this.aiReplyService.processIncomingEmail(
        tenantId,
        incoming,
      );
      this.logger.log(
        `AI reply draft created — id=${draft.id}, from=${incoming.from}`,
      );
    } catch (err) {
      this.logger.error(
        `AI reply processing failed: ${(err as Error).message}`,
        (err as Error).stack,
      );
      throw err;
    }
  }
}
