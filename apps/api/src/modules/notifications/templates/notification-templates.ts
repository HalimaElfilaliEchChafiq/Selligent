/**
 * Notification template definitions.
 * Maps each NotificationType to a title/body template string pair.
 * Templates use {{variable}} placeholders for substitution.
 */
import { NotificationType } from '../entities/notification.entity';

export interface NotificationTemplate {
  /** Title template with {{variable}} placeholders */
  title: string;
  /** Body template with {{variable}} placeholders */
  body: string;
}

/**
 * Default notification templates keyed by NotificationType.
 * Used by template.utils.ts to render final notification text.
 */
export const NOTIFICATION_TEMPLATES: Record<
  NotificationType,
  NotificationTemplate
> = {
  [NotificationType.NEW_PROSPECT]: {
    title: 'New prospect assigned: {{prospectName}}',
    body: 'You have been assigned a new prospect: {{prospectName}} ({{prospectEmail}}). View their profile to start engaging.',
  },

  [NotificationType.CONVERSATION_ASSIGNED]: {
    title: 'Conversation transferred to you',
    body: '{{transferredBy}} transferred a conversation with {{prospectName}} to you. The prospect is waiting for a response.',
  },

  [NotificationType.TASK_DUE]: {
    title: 'Task due: {{taskTitle}}',
    body: 'Your task "{{taskTitle}}" is due {{dueDate}}. Don\'t forget to complete it on time.',
  },

  [NotificationType.APPOINTMENT_REMINDER]: {
    title: 'Upcoming appointment: {{appointmentTitle}}',
    body: 'Reminder: You have an appointment "{{appointmentTitle}}" scheduled for {{appointmentDate}} at {{appointmentTime}} with {{attendeeName}}.',
  },

  [NotificationType.QUOTE_ACCEPTED]: {
    title: 'Quote accepted: {{quoteReference}}',
    body: '{{prospectName}} has accepted your quote {{quoteReference}} for {{quoteAmount}}. Time to close the deal!',
  },

  [NotificationType.QUOTE_REJECTED]: {
    title: 'Quote declined: {{quoteReference}}',
    body: '{{prospectName}} has declined your quote {{quoteReference}}. Consider following up to understand their concerns.',
  },

  [NotificationType.OPPORTUNITY_WON]: {
    title: 'Opportunity won: {{opportunityTitle}}',
    body: 'Congratulations! The opportunity "{{opportunityTitle}}" with {{prospectName}} has been marked as won ({{dealValue}}).',
  },

  [NotificationType.OPPORTUNITY_LOST]: {
    title: 'Opportunity lost: {{opportunityTitle}}',
    body: 'The opportunity "{{opportunityTitle}}" with {{prospectName}} has been marked as lost. Reason: {{lostReason}}.',
  },

  [NotificationType.SYSTEM_ALERT]: {
    title: '{{alertTitle}}',
    body: '{{alertMessage}}',
  },

  [NotificationType.MENTION]: {
    title: '{{mentionedBy}} mentioned you',
    body: '{{mentionedBy}} mentioned you in a {{contextType}}: "{{excerpt}}"',
  },
};
