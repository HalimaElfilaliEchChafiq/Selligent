/**
 * NotificationsProcessor — BullMQ job processor for async notification dispatch.
 *
 * Processes 'send-notification' jobs from the NOTIFICATIONS queue.
 * Resolves the correct channel dispatcher and delegates delivery.
 * Updates notification status on success/failure.
 */
import { Process, Processor } from '@nestjs/bull';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bull';

import { QUEUES } from '../../jobs/jobs.module';
import {
  NotificationChannel,
  NotificationStatus,
} from './entities/notification.entity';
import { NotificationsService } from './notifications.service';
import {
  DispatchPayload,
  NotificationChannelDispatcher,
} from './channels/notification-channel.interface';
import { EventBusService } from '../../events/event-bus.service';
import { EventTypes } from '../../events/event-types';

// Channel dispatchers
import { EmailDispatcher } from './channels/email.dispatcher';
import { SmsDispatcher } from './channels/sms.dispatcher';
import { WhatsAppDispatcher } from './channels/whatsapp.dispatcher';
import { PushDispatcher } from './channels/push.dispatcher';
import { InAppDispatcher } from './channels/in-app.dispatcher';

/** Shape of the job data enqueued by NotificationsService */
interface NotificationJobData {
  notificationId: string;
  tenantId: string;
  userId: string;
  channel: NotificationChannel;
  email?: string;
  phone?: string;
  title: string;
  body: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
@Processor(QUEUES.NOTIFICATIONS)
export class NotificationsProcessor {
  private readonly logger = new Logger(NotificationsProcessor.name);

  /** Channel → dispatcher map, resolved once at construction time */
  private readonly dispatchers: Map<
    NotificationChannel,
    NotificationChannelDispatcher
  >;

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly eventBus: EventBusService,
    // Individual dispatchers injected for direct reference
    private readonly emailDispatcher: EmailDispatcher,
    private readonly smsDispatcher: SmsDispatcher,
    private readonly whatsAppDispatcher: WhatsAppDispatcher,
    private readonly pushDispatcher: PushDispatcher,
    private readonly inAppDispatcher: InAppDispatcher,
  ) {
    this.dispatchers = new Map<
      NotificationChannel,
      NotificationChannelDispatcher
    >();
    this.dispatchers.set(NotificationChannel.EMAIL, this.emailDispatcher);
    this.dispatchers.set(NotificationChannel.SMS, this.smsDispatcher);
    this.dispatchers.set(NotificationChannel.WHATSAPP, this.whatsAppDispatcher);
    this.dispatchers.set(NotificationChannel.PUSH, this.pushDispatcher);
    this.dispatchers.set(NotificationChannel.IN_APP, this.inAppDispatcher);
  }

  @Process('send-notification')
  async handleSendNotification(job: Job<NotificationJobData>): Promise<void> {
    const {
      notificationId,
      tenantId,
      userId,
      channel,
      email,
      phone,
      title,
      body,
      actionUrl,
      metadata,
    } = job.data;

    this.logger.debug(
      `Processing notification job — notificationId=${notificationId}, channel=${channel}`,
    );

    const dispatcher = this.dispatchers.get(channel);

    if (!dispatcher) {
      this.logger.error(
        `No dispatcher registered for channel: ${channel}. Marking notification as failed.`,
      );
      await this.notificationsService.updateStatus(
        notificationId,
        NotificationStatus.FAILED,
        { errorMessage: `No dispatcher for channel: ${channel}` },
      );
      return;
    }

    const payload: DispatchPayload = {
      notificationId,
      tenantId,
      userId,
      email,
      phone,
      title,
      body,
      actionUrl,
      metadata,
    };

    try {
      await dispatcher.send(payload);

      // Mark as delivered for in-app, sent for external channels
      const newStatus =
        channel === NotificationChannel.IN_APP
          ? NotificationStatus.DELIVERED
          : NotificationStatus.SENT;

      await this.notificationsService.updateStatus(notificationId, newStatus, {
        sentAt: new Date(),
        deliveredAt:
          channel === NotificationChannel.IN_APP ? new Date() : undefined,
      });

      this.eventBus.publish({
        type: EventTypes.NOTIFICATION.SENT,
        occurredAt: new Date().toISOString(),
        tenantId,
        payload: { notificationId, channel, userId },
      });

      this.logger.log(
        `Notification dispatched — id=${notificationId}, channel=${channel}`,
      );
    } catch (err) {
      const errorMessage = (err as Error).message;

      this.logger.error(
        `Notification dispatch failed — id=${notificationId}, channel=${channel}: ${errorMessage}`,
        (err as Error).stack,
      );

      // Only mark as failed on the final attempt
      if (job.attemptsMade >= (job.opts?.attempts ?? 3) - 1) {
        await this.notificationsService.updateStatus(
          notificationId,
          NotificationStatus.FAILED,
          { errorMessage },
        );

        this.eventBus.publish({
          type: EventTypes.NOTIFICATION.FAILED,
          occurredAt: new Date().toISOString(),
          tenantId,
          payload: { notificationId, channel, userId, errorMessage },
        });
      }

      // Re-throw so BullMQ retries
      throw err;
    }
  }
}
