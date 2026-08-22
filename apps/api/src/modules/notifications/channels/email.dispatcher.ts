/**
 * Email channel dispatcher.
 * Delivers notifications via SMTP using the existing EmailService (nodemailer → Mailpit in dev).
 */
import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannel } from '../entities/notification.entity';
import {
  DispatchPayload,
  NotificationChannelDispatcher,
} from './notification-channel.interface';
import { EmailService } from '../../email/email.service';

@Injectable()
export class EmailDispatcher implements NotificationChannelDispatcher {
  readonly channel = NotificationChannel.EMAIL;

  private readonly logger = new Logger(EmailDispatcher.name);

  constructor(private readonly emailService: EmailService) {}

  async send(payload: DispatchPayload): Promise<void> {
    if (!payload.email) {
      this.logger.warn(
        `Cannot send email notification ${payload.notificationId}: no email address for user ${payload.userId}`,
      );
      return;
    }

    try {
      await this.emailService.sendNotification(
        payload.email,
        payload.title,
        payload.body,
        payload.actionUrl,
      );

      this.logger.log(
        `Email notification sent — notificationId=${payload.notificationId}, to=${payload.email}`,
      );
    } catch (err) {
      this.logger.error(
        `Failed to send email notification ${payload.notificationId} to ${payload.email}`,
        (err as Error).stack,
      );
      throw err;
    }
  }
}
