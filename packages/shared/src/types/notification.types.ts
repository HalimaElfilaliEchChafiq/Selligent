/**
 * Notification types shared between backend and frontend.
 */

/** Channels through which notifications can be delivered */
export enum NotificationChannel {
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  WHATSAPP = 'WHATSAPP',
  PUSH = 'PUSH',
  IN_APP = 'IN_APP',
}

/** Notification priority levels */
export enum NotificationPriority {
  LOW = 'LOW',
  NORMAL = 'NORMAL',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

/** Notification delivery status */
export enum NotificationStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  FAILED = 'FAILED',
  READ = 'READ',
}

/** In-app notification entity */
export interface Notification {
  id: string;
  tenantId: string;
  userId: string;
  channel: NotificationChannel;
  priority: NotificationPriority;
  status: NotificationStatus;
  title: string;
  body: string;
  iconUrl?: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
  readAt?: Date | string;
  sentAt?: Date | string;
  createdAt: Date | string;
}

/** Notification template */
export interface NotificationTemplate {
  id: string;
  tenantId: string;
  name: string;
  channel: NotificationChannel;
  subject?: string;
  body: string;
  variables: string[];
  isActive: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}

/** Notification send request */
export interface SendNotificationRequest {
  userId: string;
  channel: NotificationChannel;
  title: string;
  body: string;
  priority?: NotificationPriority;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}
