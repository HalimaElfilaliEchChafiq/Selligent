/**
 * SMS channel dispatcher (placeholder).
 * Logs the notification intent. Full Twilio integration to be added in a future phase.
 */
import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannel } from '../entities/notification.entity';
import {
  DispatchPayload,
  NotificationChannelDispatcher,
} from './notification-channel.interface';

@Injectable()
export class SmsDispatcher implements NotificationChannelDispatcher {
  readonly channel = NotificationChannel.SMS;

  private readonly logger = new Logger(SmsDispatcher.name);

  async send(payload: DispatchPayload): Promise<void> {
    // TODO: Integrate with Twilio SMS API
    // For now, log the intent so the notification pipeline works end-to-end
    this.logger.log(
      `[PLACEHOLDER] SMS notification queued — notificationId=${payload.notificationId}, ` +
        `userId=${payload.userId}, phone=${payload.phone ?? 'N/A'}, ` +
        `title="${payload.title}"`,
    );
  }
}
