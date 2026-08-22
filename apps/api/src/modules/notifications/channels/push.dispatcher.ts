/**
 * Push notification channel dispatcher (placeholder).
 * Logs the notification intent. FCM/APNs integration to be added when mobile app is built.
 */
import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannel } from '../entities/notification.entity';
import {
  DispatchPayload,
  NotificationChannelDispatcher,
} from './notification-channel.interface';

@Injectable()
export class PushDispatcher implements NotificationChannelDispatcher {
  readonly channel = NotificationChannel.PUSH;

  private readonly logger = new Logger(PushDispatcher.name);

  async send(payload: DispatchPayload): Promise<void> {
    // TODO: Integrate with Firebase Cloud Messaging (FCM) and/or Apple Push Notification service (APNs)
    this.logger.log(
      `[PLACEHOLDER] Push notification queued — notificationId=${payload.notificationId}, ` +
        `userId=${payload.userId}, title="${payload.title}"`,
    );
  }
}
