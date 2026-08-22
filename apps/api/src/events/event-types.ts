/**
 * Domain event type constants.
 * All event names used throughout the application are defined here.
 * Use dot-notation namespacing: <domain>.<entity>.<action>
 */
export const EventTypes = {
  // ─── Auth ───────────────────────────────────────────────────────────────
  AUTH: {
    USER_LOGGED_IN: 'auth.user.logged_in',
    USER_LOGGED_OUT: 'auth.user.logged_out',
    PASSWORD_RESET_REQUESTED: 'auth.password.reset_requested',
    PASSWORD_CHANGED: 'auth.password.changed',
    TOKEN_REFRESHED: 'auth.token.refreshed',
  },

  // ─── Tenant ─────────────────────────────────────────────────────────────
  TENANT: {
    CREATED: 'tenant.created',
    UPDATED: 'tenant.updated',
    SUSPENDED: 'tenant.suspended',
    PLAN_CHANGED: 'tenant.plan.changed',
  },

  // ─── User ────────────────────────────────────────────────────────────────
  USER: {
    CREATED: 'user.created',
    UPDATED: 'user.updated',
    DEACTIVATED: 'user.deactivated',
    ROLE_CHANGED: 'user.role.changed',
    INVITED: 'user.invited',
  },

  // ─── Prospect ────────────────────────────────────────────────────────────
  PROSPECT: {
    CREATED: 'prospect.created',
    UPDATED: 'prospect.updated',
    DELETED: 'prospect.deleted',
    ASSIGNED: 'prospect.assigned',
    NOTE_ADDED: 'prospect.note.added',
    MERGED: 'prospect.merged',
    ANONYMIZED: 'prospect.anonymized',
    SCORE_UPDATED: 'prospect.score.updated',
    IMPORTED: 'prospect.imported',
    QUALIFIED: 'prospect.qualified',
    CONVERTED: 'prospect.converted',
    ENRICHED: 'prospect.enriched',
  },

  // ─── Conversation ────────────────────────────────────────────────────────
  CONVERSATION: {
    STARTED: 'conversation.started',
    MESSAGE_RECEIVED: 'conversation.message.received',
    MESSAGE_SENT: 'conversation.message.sent',
    HANDOFF_REQUESTED: 'conversation.handoff.requested',
    CLOSED: 'conversation.closed',
  },

  // ─── AI ──────────────────────────────────────────────────────────────────
  AI: {
    RESPONSE_GENERATED: 'ai.response.generated',
    TRAINING_STARTED: 'ai.training.started',
    TRAINING_COMPLETED: 'ai.training.completed',
  },

  // ─── CRM Sync ────────────────────────────────────────────────────────────
  CRM_SYNC: {
    STARTED: 'crm_sync.started',
    COMPLETED: 'crm_sync.completed',
    FAILED: 'crm_sync.failed',
    CONTACT_SYNCED: 'crm_sync.contact.synced',
  },

  // ─── Payment ─────────────────────────────────────────────────────────────
  PAYMENT: {
    INVOICE_CREATED: 'payment.invoice.created',
    PAYMENT_SUCCEEDED: 'payment.succeeded',
    PAYMENT_FAILED: 'payment.failed',
    SUBSCRIPTION_CANCELLED: 'payment.subscription.cancelled',
  },

  // ─── Storage ─────────────────────────────────────────────────────────────
  STORAGE: {
    FILE_UPLOADED: 'storage.file.uploaded',
    FILE_DELETED: 'storage.file.deleted',
  },

  // ─── Notification ────────────────────────────────────────────────────────
  NOTIFICATION: {
    SENT: 'notification.sent',
    FAILED: 'notification.failed',
    READ: 'notification.read',
  },

  // ─── Quote ──────────────────────────────────────────────────────────────
  QUOTE: {
    CREATED: 'quote.created',
    ACCEPTED: 'quote.accepted',
    REJECTED: 'quote.rejected',
  },

  // ─── Task ───────────────────────────────────────────────────────────────
  TASK: {
    DUE_SOON: 'task.due_soon',
  },

  // ─── Calendar ───────────────────────────────────────────────────────────
  CALENDAR: {
    APPOINTMENT_REMINDER: 'calendar.appointment.reminder',
  },

  // ─── Email ──────────────────────────────────────────────────────────────
  EMAIL: {
    SENT: 'email.sent',
    DELIVERED: 'email.delivered',
    OPENED: 'email.opened',
    CLICKED: 'email.clicked',
    BOUNCED: 'email.bounced',
    COMPLAINED: 'email.complained',
    UNSUBSCRIBED: 'email.unsubscribed',
    SEQUENCE_ENROLLED: 'email.sequence.enrolled',
    SEQUENCE_COMPLETED: 'email.sequence.completed',
    AI_REPLY_GENERATED: 'email.ai_reply.generated',
  },
} as const;
