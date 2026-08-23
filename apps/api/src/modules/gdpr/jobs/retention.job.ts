/**
 * RetentionJob — scheduled GDPR data retention cleanup.
 * Runs nightly at 02:00 UTC.
 * Only deletes already-anonymised prospect records that have exceeded the
 * tenant-configured retention period.
 */
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { GdprService } from '../gdpr.service';

@Injectable()
export class RetentionJob {
  private readonly logger = new Logger(RetentionJob.name);

  constructor(private readonly gdprService: GdprService) {}

  @Cron('0 2 * * *', { name: 'gdpr-retention-cleanup', timeZone: 'UTC' })
  async runRetentionCleanup(): Promise<void> {
    this.logger.log('GDPR retention cleanup job started');
    try {
      const result = await this.gdprService.runRetentionCleanup();
      this.logger.log(`GDPR retention cleanup completed`, result);
    } catch (err) {
      this.logger.error('GDPR retention cleanup failed', err);
    }
  }
}
