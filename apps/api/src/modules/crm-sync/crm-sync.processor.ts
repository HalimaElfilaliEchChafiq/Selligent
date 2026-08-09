/**
 * CrmSyncProcessor — BullMQ job processor for CRM sync operations.
 *
 * Queue: crm-sync:jobs
 * Max retries: 6 (exponential backoff 1s → 32s)
 * On final failure: job data moved to crm-sync:dlq
 */
import { Process, Processor, OnQueueFailed } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import {
  CrmSyncService,
  CRM_SYNC_QUEUE,
  type SyncJobPayload,
} from './crm-sync.service';

@Processor(CRM_SYNC_QUEUE)
export class CrmSyncProcessor {
  private readonly logger = new Logger(CrmSyncProcessor.name);

  constructor(private readonly crmSyncService: CrmSyncService) {}

  @Process({ concurrency: 3 })
  async processSync(job: Job<SyncJobPayload>): Promise<void> {
    this.logger.debug(
      `Processing CRM sync job ${job.id}: ${job.data.entityType} for connection ${job.data.connectionId}`,
    );
    await this.crmSyncService.processSyncJob(job.data);
  }

  @OnQueueFailed()
  async onFailed(job: Job<SyncJobPayload>, error: Error): Promise<void> {
    const isLastAttempt = job.attemptsMade >= (job.opts.attempts ?? 6);

    if (isLastAttempt) {
      this.logger.error(
        `CRM sync job ${job.id} permanently failed after ${job.attemptsMade} attempts: ${error.message}`,
      );
      await this.crmSyncService.onJobFailed({
        data: job.data,
        attemptsMade: job.attemptsMade,
        failedReason: error.message,
      });
    } else {
      this.logger.warn(
        `CRM sync job ${job.id} failed (attempt ${job.attemptsMade}/${job.opts.attempts ?? 6}): ${error.message}`,
      );
    }
  }
}
