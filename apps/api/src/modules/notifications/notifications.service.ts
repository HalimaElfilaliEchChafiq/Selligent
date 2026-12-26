/**
 * NotificationsService — core notification orchestration.
 *
 * Responsibilities:
 *  - Create notification records in the database
 *  - Check user preferences before dispatching
 *  - Render templates with variable substitution
 *  - Queue notifications for async delivery via BullMQ
 *  - Provide in-app notification CRUD (list, mark-read, unread-count)
 */
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bull';
import { IsNull, Repository } from 'typeorm';
import { Queue } from 'bull';

import {
  Notification,
  NotificationChannel,
  NotificationStatus,
  NotificationType,
} from './entities/notification.entity';
import { User } from '../users/entities/user.entity';
import { NotificationPreferencesService } from './notification-preferences.service';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';
import { renderNotification } from './templates/template.utils';
import { paginated } from '../../common/dto/api-response.dto';
import { QUEUES } from '../../jobs/jobs.module';
import { EventBusService, DomainEvent } from '../../events/event-bus.service';
import { EventTypes } from '../../events/event-types';

/** Options for the high-level sendToUser API */
export interface SendNotificationOptions {
  /** Specific channels to use (overrides user preferences) */
  channels?: NotificationChannel[];
  /** Action URL for deep-linking */
  actionUrl?: string;
  /** Resource reference (e.g. prospect, quote) */
  resourceType?: string;
  resourceId?: string;
  /** Additional metadata stored on the notification */
  metadata?: Record<string, unknown>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectQueue(QUEUES.NOTIFICATIONS)
    private readonly notificationQueue: Queue,
    private readonly preferencesService: NotificationPreferencesService,
    private readonly eventBus: EventBusService,
  ) {}

  // ───────────────────────────────────────────────────────────────────────────
  // High-level API — called by event listeners
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Send a notification to a specific user.
   * Checks preferences, renders templates, creates records, and queues for async dispatch.
   *
   * @param tenantId  - Tenant context
   * @param userId    - Recipient user ID
   * @param type      - Notification event type
   * @param variables - Template variables for rendering title/body
   * @param options   - Optional overrides for channels, action URL, etc.
   */
  async sendToUser(
    tenantId: string,
    userId: string,
    type: NotificationType,
    variables: Record<string, string>,
    options?: SendNotificationOptions,
  ): Promise<void> {
    // Render notification text from templates
    const { title, body } = renderNotification(type, variables);

    // Resolve which channels to use
    const channelsToSend = options?.channels ?? [
      NotificationChannel.IN_APP,
      NotificationChannel.EMAIL,
    ];

    // Load user for contact details
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      this.logger.warn(`Cannot send notification: user ${userId} not found`);
      return;
    }

    for (const channel of channelsToSend) {
      // Check user preferences
      const shouldSend = await this.preferencesService.shouldNotify(
        tenantId,
        userId,
        type,
        channel,
      );

      if (!shouldSend) {
        this.logger.debug(
          `Notification suppressed by user preference — user=${userId}, type=${type}, channel=${channel}`,
        );
        continue;
      }

      // Check quiet hours (queue for later delivery instead of suppressing)
      const inQuietHours = await this.preferencesService.isInQuietHours(
        tenantId,
        userId,
        type,
      );

      // Create the notification record
      const notification = this.notificationRepo.create({
        tenantId,
        userId,
        type,
        channel,
        status: NotificationStatus.PENDING,
        title,
        body,
        actionUrl: options?.actionUrl ?? null,
        resourceType: options?.resourceType ?? null,
        resourceId: options?.resourceId ?? null,
        metadata: options?.metadata ?? {},
      });

      const saved = await this.notificationRepo.save(notification);

      // Queue for async delivery
      const delay = inQuietHours
        ? this.calculateQuietHoursDelay(tenantId, userId, type)
        : 0;

      await this.notificationQueue.add(
        'send-notification',
        {
          notificationId: saved.id,
          tenantId,
          userId,
          channel,
          email: user.email,
          phone: user.phone,
          title,
          body,
          actionUrl: options?.actionUrl,
          metadata: options?.metadata,
        },
        {
          delay: delay > 0 ? delay : undefined,
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
        },
      );

      this.logger.debug(
        `Notification queued — id=${saved.id}, type=${type}, channel=${channel}, ` +
          `userId=${userId}${delay > 0 ? `, delayed=${delay}ms` : ''}`,
      );
    }
  }

  /**
   * Send a notification to all users with a specific role in a tenant.
   * Useful for system alerts to all company admins.
   */
  async sendToRole(
    tenantId: string,
    role: string,
    type: NotificationType,
    variables: Record<string, string>,
    options?: SendNotificationOptions,
  ): Promise<void> {
    const users = await this.userRepo.find({
      where: { tenantId, role: role as User['role'] },
    });

    for (const user of users) {
      await this.sendToUser(tenantId, user.id, type, variables, options);
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Low-level CRUD — used by controller
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Create a single notification record directly (bypasses preferences).
   */
  async create(
    tenantId: string,
    dto: CreateNotificationDto,
  ): Promise<Notification> {
    const notification = this.notificationRepo.create({
      ...dto,
      tenantId,
      status: NotificationStatus.PENDING,
    });
    return this.notificationRepo.save(notification);
  }

  /**
   * List in-app notifications for the current user (paginated + filtered).
   */
  async findAll(
    tenantId: string,
    userId: string,
    query: ListNotificationsQueryDto,
  ) {
    const {
      page = 1,
      pageSize = 20,
      sortBy,
      sortOrder,
      type,
      status,
      isRead,
    } = query;

    const qb = this.notificationRepo
      .createQueryBuilder('n')
      .where('n.tenant_id = :tenantId', { tenantId })
      .andWhere('n.user_id = :userId', { userId })
      .andWhere('n.channel = :channel', {
        channel: NotificationChannel.IN_APP,
      });

    if (type) {
      qb.andWhere('n.type = :type', { type });
    }

    if (status) {
      qb.andWhere('n.status = :status', { status });
    }

    if (isRead === true) {
      qb.andWhere('n.read_at IS NOT NULL');
    } else if (isRead === false) {
      qb.andWhere('n.read_at IS NULL');
    }

    // Sorting
    const orderField =
      sortBy && ['createdAt', 'type', 'status'].includes(sortBy)
        ? `n.${sortBy}`
        : 'n.created_at';
    qb.orderBy(orderField, sortOrder ?? 'DESC');

    // Pagination
    const skip = (page - 1) * pageSize;
    qb.skip(skip).take(pageSize);

    const [items, total] = await qb.getManyAndCount();

    return paginated(items, total, page, pageSize);
  }

  /**
   * Get a single notification by ID.
   */
  async findById(tenantId: string, id: string): Promise<Notification> {
    const notification = await this.notificationRepo.findOne({
      where: { id, tenantId },
    });

    if (!notification) {
      throw new NotFoundException(`Notification ${id} not found`);
    }

    return notification;
  }

  /**
   * Mark a single notification as read.
   */
  async markAsRead(
    tenantId: string,
    userId: string,
    id: string,
  ): Promise<Notification> {
    const notification = await this.notificationRepo.findOne({
      where: { id, tenantId, userId },
    });

    if (!notification) {
      throw new NotFoundException(`Notification ${id} not found`);
    }

    notification.readAt = new Date();
    notification.status = NotificationStatus.READ;
    const saved = await this.notificationRepo.save(notification);

    this.eventBus.publish({
      type: EventTypes.NOTIFICATION.READ,
      occurredAt: new Date().toISOString(),
      tenantId,
      payload: { notificationId: id, userId },
    } as DomainEvent);

    return saved;
  }

  /**
   * Mark all in-app notifications as read for the current user.
   */
  async markAllAsRead(tenantId: string, userId: string): Promise<number> {
    const result = await this.notificationRepo
      .createQueryBuilder()
      .update(Notification)
      .set({
        readAt: new Date(),
        status: NotificationStatus.READ,
      })
      .where('tenant_id = :tenantId', { tenantId })
      .andWhere('user_id = :userId', { userId })
      .andWhere('channel = :channel', { channel: NotificationChannel.IN_APP })
      .andWhere('read_at IS NULL')
      .execute();

    return result.affected ?? 0;
  }

  /**
   * Get unread in-app notification count for the current user.
   */
  async getUnreadCount(tenantId: string, userId: string): Promise<number> {
    return this.notificationRepo.count({
      where: {
        tenantId,
        userId,
        channel: NotificationChannel.IN_APP,
        readAt: IsNull(),
      },
    });
  }

  /**
   * Delete notifications older than the given date (cleanup job).
   */
  async deleteOld(tenantId: string, olderThan: Date): Promise<number> {
    const result = await this.notificationRepo
      .createQueryBuilder()
      .delete()
      .from(Notification)
      .where('tenant_id = :tenantId', { tenantId })
      .andWhere('created_at < :olderThan', { olderThan })
      .execute();

    return result.affected ?? 0;
  }

  /**
   * Update notification status after dispatch attempt.
   */
  async updateStatus(
    id: string,
    status: NotificationStatus,
    extra?: { sentAt?: Date; deliveredAt?: Date; errorMessage?: string },
  ): Promise<void> {
    await this.notificationRepo.update(id, {
      status,
      ...extra,
    });
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  /**
   * Calculate how long to delay a notification that falls within quiet hours.
   * Returns the delay in milliseconds until quiet hours end.
   * Falls back to 0 if calculation fails (deliver immediately).
   */
  private calculateQuietHoursDelay(
    _tenantId: string,
    _userId: string,
    _type: NotificationType,
  ): number {
    // For v1, deliver immediately but with a 'delayed' flag.
    // A more sophisticated implementation would look up the preference
    // and calculate the exact delay until quiet hours end.
    // Returning 0 here means the notification is delivered immediately,
    // which is the safest default until quiet hours scheduling is refined.
    return 0;
  }
}
