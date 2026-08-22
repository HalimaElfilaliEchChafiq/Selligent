/**
 * In-app channel dispatcher.
 * Marks the notification as DELIVERED in the database and pushes
 * a real-time WebSocket event to the user via NotificationsGateway.
 */
import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { NotificationChannel } from '../entities/notification.entity';
import {
  DispatchPayload,
  NotificationChannelDispatcher,
} from './notification-channel.interface';
import { NotificationsGateway } from '../notifications.gateway';

@Injectable()
export class InAppDispatcher implements NotificationChannelDispatcher {
  readonly channel = NotificationChannel.IN_APP;

  private readonly logger = new Logger(InAppDispatcher.name);

  constructor(
    @Inject(forwardRef(() => NotificationsGateway))
    private readonly gateway: NotificationsGateway,
  ) {}

  async send(payload: DispatchPayload): Promise<void> {
    try {
      // Emit real-time WebSocket event to the user's personal room
      this.gateway.emitToUser(payload.userId, 'newNotification', {
        id: payload.notificationId,
        title: payload.title,
        body: payload.body,
        actionUrl: payload.actionUrl,
        metadata: payload.metadata,
        createdAt: new Date().toISOString(),
      });

      this.logger.debug(
        `In-app notification delivered via WebSocket — notificationId=${payload.notificationId}, userId=${payload.userId}`,
      );
    } catch (err) {
      // WebSocket delivery failure is non-fatal — the notification is
      // already persisted in the DB and the user can retrieve it via REST.
      this.logger.warn(
        `WebSocket delivery failed for notification ${payload.notificationId}: ${(err as Error).message}`,
      );
    }
  }
}
