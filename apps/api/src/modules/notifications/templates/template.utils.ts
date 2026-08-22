/**
 * Template rendering utilities.
 * Performs {{variable}} substitution on notification template strings.
 */
import { NotificationType } from '../entities/notification.entity';
import {
  NOTIFICATION_TEMPLATES,
  NotificationTemplate,
} from './notification-templates';

/**
 * Replace all {{variable}} placeholders in a template string
 * with values from the provided variables map.
 *
 * Unmatched placeholders are replaced with an empty string
 * to avoid leaking template syntax into user-facing text.
 *
 * @param template  - Template string containing {{variable}} placeholders
 * @param variables - Key-value map of replacement values
 * @returns Rendered string with all placeholders substituted
 */
export function renderTemplate(
  template: string,
  variables: Record<string, string>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    return variables[key] ?? '';
  });
}

/**
 * Render a full notification (title + body) from a NotificationType
 * and a set of template variables.
 *
 * @param type      - The notification type to look up templates for
 * @param variables - Key-value map of replacement values
 * @returns Object with rendered title and body strings
 */
export function renderNotification(
  type: NotificationType,
  variables: Record<string, string>,
): { title: string; body: string } {
  const template: NotificationTemplate | undefined =
    NOTIFICATION_TEMPLATES[type];

  if (!template) {
    return {
      title: 'Notification',
      body: 'You have a new notification.',
    };
  }

  return {
    title: renderTemplate(template.title, variables),
    body: renderTemplate(template.body, variables),
  };
}
