/**
 * Notification channel dispatcher interface.
 * Each delivery channel (email, SMS, WhatsApp, push, in-app)
 * implements this interface using the strategy pattern.
 */
import { NotificationChannel } from '../entities/notification.entity';

/**
 * Payload passed to channel dispatchers containing
 * all information needed to deliver a notification.
 */
export interface DispatchPayload {
  /** The notification database record ID */
  notificationId: string;
  /** Tenant context */
  tenantId: string;
  /** Recipient user ID */
  userId: string;
  /** Recipient email address (for email channel) */
  email?: string;
  /** Recipient phone number in E.164 format (for SMS/WhatsApp channels) */
  phone?: string;
  /** Rendered notification title */
  title: string;
  /** Rendered notification body */
  body: string;
  /** Optional deep-link URL to relevant resource */
  actionUrl?: string;
  /** Additional metadata for the dispatcher */
  metadata?: Record<string, unknown>;
}

/**
 * All channel dispatchers implement this interface.
 * The NotificationsProcessor resolves the correct dispatcher
 * by matching on the `channel` property.
 */
export interface NotificationChannelDispatcher {
  /** Which channel this dispatcher handles */
  readonly channel: NotificationChannel;

  /**
   * Deliver the notification via this channel.
   * Implementations should throw on unrecoverable errors
   * (retries are handled by BullMQ).
   */
  send(payload: DispatchPayload): Promise<void>;
}

/**
 * DI token for injecting all channel dispatchers.
 * Used with @Inject(NOTIFICATION_DISPATCHERS) in the processor.
 */
export const NOTIFICATION_DISPATCHERS = 'NOTIFICATION_DISPATCHERS';
