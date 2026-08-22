/**
 * NotificationEventListener — bridges domain events to user notifications.
 *
 * Listens for business domain events (prospect assigned, conversation transferred, etc.)
 * and creates user notifications via NotificationsService.
 *
 * Uses @nestjs/event-emitter OnEvent decorator for subscription.
 */
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { EventTypes } from '../../../events/event-types';
import { DomainEvent } from '../../../events/event-bus.service';
import { NotificationType } from '../entities/notification.entity';
import { NotificationsService } from '../notifications.service';

@Injectable()
export class NotificationEventListener {
  private readonly logger = new Logger(NotificationEventListener.name);

  constructor(private readonly notificationsService: NotificationsService) {}

  // ─── Prospect Assigned ────────────────────────────────────────────────────

  @OnEvent(EventTypes.PROSPECT.ASSIGNED)
  async handleProspectAssigned(event: DomainEvent): Promise<void> {
    this.logger.debug(`Handling ${event.type} for notification dispatch`);

    const { assignedToUserId, prospectName, prospectEmail, prospectId } =
      event.payload as {
        assignedToUserId: string;
        prospectName: string;
        prospectEmail: string;
        prospectId: string;
      };

    if (!assignedToUserId) {
      return;
    }

    await this.notificationsService.sendToUser(
      event.tenantId,
      assignedToUserId,
      NotificationType.NEW_PROSPECT,
      {
        prospectName: prospectName ?? 'Unknown',
        prospectEmail: prospectEmail ?? '',
      },
      {
        actionUrl: `/prospects/${prospectId}`,
        resourceType: 'prospect',
        resourceId: prospectId,
      },
    );
  }

  // ─── Conversation Handoff / Transfer ──────────────────────────────────────

  @OnEvent(EventTypes.CONVERSATION.HANDOFF_REQUESTED)
  async handleConversationTransferred(event: DomainEvent): Promise<void> {
    this.logger.debug(`Handling ${event.type} for notification dispatch`);

    const { targetUserId, transferredByName, prospectName, conversationId } =
      event.payload as {
        targetUserId: string;
        transferredByName: string;
        prospectName: string;
        conversationId: string;
      };

    if (!targetUserId) {
      return;
    }

    await this.notificationsService.sendToUser(
      event.tenantId,
      targetUserId,
      NotificationType.CONVERSATION_ASSIGNED,
      {
        transferredBy: transferredByName ?? 'A team member',
        prospectName: prospectName ?? 'a prospect',
      },
      {
        actionUrl: `/conversations/${conversationId}`,
        resourceType: 'conversation',
        resourceId: conversationId,
      },
    );
  }

  // ─── Quote Accepted ────────────────────────────────────────────────────────

  @OnEvent('quote.accepted')
  async handleQuoteAccepted(event: DomainEvent): Promise<void> {
    this.logger.debug(`Handling ${event.type} for notification dispatch`);

    const {
      createdByUserId,
      quoteReference,
      prospectName,
      quoteAmount,
      quoteId,
    } = event.payload as {
      createdByUserId: string;
      quoteReference: string;
      prospectName: string;
      quoteAmount: string;
      quoteId: string;
    };

    if (!createdByUserId) {
      return;
    }

    await this.notificationsService.sendToUser(
      event.tenantId,
      createdByUserId,
      NotificationType.QUOTE_ACCEPTED,
      {
        quoteReference: quoteReference ?? '',
        prospectName: prospectName ?? 'A prospect',
        quoteAmount: quoteAmount ?? '',
      },
      {
        actionUrl: `/quotes/${quoteId}`,
        resourceType: 'quote',
        resourceId: quoteId,
      },
    );
  }

  // ─── Quote Rejected ────────────────────────────────────────────────────────

  @OnEvent('quote.rejected')
  async handleQuoteRejected(event: DomainEvent): Promise<void> {
    this.logger.debug(`Handling ${event.type} for notification dispatch`);

    const { createdByUserId, quoteReference, prospectName, quoteId } =
      event.payload as {
        createdByUserId: string;
        quoteReference: string;
        prospectName: string;
        quoteId: string;
      };

    if (!createdByUserId) {
      return;
    }

    await this.notificationsService.sendToUser(
      event.tenantId,
      createdByUserId,
      NotificationType.QUOTE_REJECTED,
      {
        quoteReference: quoteReference ?? '',
        prospectName: prospectName ?? 'A prospect',
      },
      {
        actionUrl: `/quotes/${quoteId}`,
        resourceType: 'quote',
        resourceId: quoteId,
      },
    );
  }

  // ─── Task Due ──────────────────────────────────────────────────────────────

  @OnEvent('task.due_soon')
  async handleTaskDue(event: DomainEvent): Promise<void> {
    this.logger.debug(`Handling ${event.type} for notification dispatch`);

    const { assigneeUserId, taskTitle, dueDate, taskId } = event.payload as {
      assigneeUserId: string;
      taskTitle: string;
      dueDate: string;
      taskId: string;
    };

    if (!assigneeUserId) {
      return;
    }

    await this.notificationsService.sendToUser(
      event.tenantId,
      assigneeUserId,
      NotificationType.TASK_DUE,
      {
        taskTitle: taskTitle ?? 'Untitled Task',
        dueDate: dueDate ?? 'soon',
      },
      {
        actionUrl: `/tasks/${taskId}`,
        resourceType: 'task',
        resourceId: taskId,
      },
    );
  }

  // ─── Appointment Reminder ──────────────────────────────────────────────────

  @OnEvent('calendar.appointment.reminder')
  async handleAppointmentReminder(event: DomainEvent): Promise<void> {
    this.logger.debug(`Handling ${event.type} for notification dispatch`);

    const {
      attendeeUserId,
      appointmentTitle,
      appointmentDate,
      appointmentTime,
      attendeeName,
      appointmentId,
    } = event.payload as {
      attendeeUserId: string;
      appointmentTitle: string;
      appointmentDate: string;
      appointmentTime: string;
      attendeeName: string;
      appointmentId: string;
    };

    if (!attendeeUserId) {
      return;
    }

    await this.notificationsService.sendToUser(
      event.tenantId,
      attendeeUserId,
      NotificationType.APPOINTMENT_REMINDER,
      {
        appointmentTitle: appointmentTitle ?? 'Appointment',
        appointmentDate: appointmentDate ?? '',
        appointmentTime: appointmentTime ?? '',
        attendeeName: attendeeName ?? '',
      },
      {
        actionUrl: `/calendar/appointments/${appointmentId}`,
        resourceType: 'appointment',
        resourceId: appointmentId,
      },
    );
  }

  // ─── Plan Limit Approaching (System Alert to Company Admins) ──────────────

  @OnEvent(EventTypes.TENANT.PLAN_CHANGED)
  async handlePlanLimitApproaching(event: DomainEvent): Promise<void> {
    this.logger.debug(`Handling ${event.type} for notification dispatch`);

    const { alertTitle, alertMessage, severity } = event.payload as {
      alertTitle?: string;
      alertMessage?: string;
      severity?: string;
    };

    // Only notify if this is a limit warning (not a regular plan change)
    if (!alertTitle || severity !== 'warning') {
      return;
    }

    await this.notificationsService.sendToRole(
      event.tenantId,
      'company_admin',
      NotificationType.SYSTEM_ALERT,
      {
        alertTitle: alertTitle ?? 'System Alert',
        alertMessage: alertMessage ?? '',
      },
    );
  }
}
