/**
 * WhatsApp channel dispatcher (placeholder).
 * Logs the notification intent. Full Meta Cloud API integration to be added in Phase 24.
 */
import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannel } from '../entities/notification.entity';
import {
  DispatchPayload,
  NotificationChannelDispatcher,
} from './notification-channel.interface';

@Injectable()
export class WhatsAppDispatcher implements NotificationChannelDispatcher {
  readonly channel = NotificationChannel.WHATSAPP;

  private readonly logger = new Logger(WhatsAppDispatcher.name);

  async send(payload: DispatchPayload): Promise<void> {
    // TODO: Integrate with Meta WhatsApp Business Cloud API
    // Will require template message approval for messages outside the 24h session window
    this.logger.log(
      `[PLACEHOLDER] WhatsApp notification queued — notificationId=${payload.notificationId}, ` +
        `userId=${payload.userId}, phone=${payload.phone ?? 'N/A'}, ` +
        `title="${payload.title}"`,
    );
  }
}
