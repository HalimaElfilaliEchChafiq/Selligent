import {
  Entity,
  Column,
  Index,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';

export enum AnalyticsEventType {
  // Prospect events
  PROSPECT_CREATED = 'prospect.created',
  PROSPECT_QUALIFIED = 'prospect.qualified',
  PROSPECT_CONVERTED = 'prospect.converted',
  PROSPECT_LOST = 'prospect.lost',
  // Conversation events
  CONVERSATION_STARTED = 'conversation.started',
  CONVERSATION_CLOSED = 'conversation.closed',
  CONVERSATION_TRANSFERRED = 'conversation.transferred',
  MESSAGE_SENT = 'message.sent',
  // Quote events
  QUOTE_CREATED = 'quote.created',
  QUOTE_SENT = 'quote.sent',
  QUOTE_ACCEPTED = 'quote.accepted',
  QUOTE_REJECTED = 'quote.rejected',
  // Opportunity events
  OPPORTUNITY_CREATED = 'opportunity.created',
  OPPORTUNITY_WON = 'opportunity.won',
  OPPORTUNITY_LOST = 'opportunity.lost',
  OPPORTUNITY_STAGE_CHANGED = 'opportunity.stage_changed',
  // Widget events
  WIDGET_OPENED = 'widget.opened',
  WIDGET_CLOSED = 'widget.closed',
  // Email events
  EMAIL_SENT = 'email.sent',
  EMAIL_OPENED = 'email.opened',
  EMAIL_CLICKED = 'email.clicked',
  // Appointment events
  APPOINTMENT_BOOKED = 'appointment.booked',
  APPOINTMENT_COMPLETED = 'appointment.completed',
  APPOINTMENT_CANCELLED = 'appointment.cancelled',
  // User events
  USER_LOGIN = 'user.login',
  USER_INVITED = 'user.invited',
}

/**
 * AnalyticsEvent entity — immutable event stream for analytics processing.
 * Append-only: NO soft delete, NO updatedAt.
 * Powers real-time dashboards and historical analysis.
 */
@Entity('analytics_events')
@Index('idx_analytics_events_tenant_id', ['tenantId'])
@Index('idx_analytics_events_type', ['type'])
@Index('idx_analytics_events_user_id', ['userId'])
@Index('idx_analytics_events_resource_id', ['resourceId'])
@Index('idx_analytics_events_created_at', ['createdAt'])
@Index('idx_analytics_events_tenant_type_at', ['tenantId', 'type', 'createdAt'])
export class AnalyticsEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  @Index('idx_analytics_events_tenant_id_fk')
  tenantId!: string;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  @Index('idx_analytics_events_user_id_fk')
  userId!: string | null;

  @Column({
    name: 'type',
    type: 'enum',
    enum: AnalyticsEventType,
  })
  type!: AnalyticsEventType;

  @Column({
    name: 'resource_type',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  resourceType!: string | null;

  @Column({ name: 'resource_id', type: 'uuid', nullable: true })
  resourceId!: string | null;

  @Column({ name: 'properties', type: 'jsonb', default: {} })
  properties!: Record<string, unknown>;

  @Column({ name: 'ip_address', type: 'varchar', length: 45, nullable: true })
  ipAddress!: string | null;

  @Column({ name: 'session_id', type: 'varchar', length: 255, nullable: true })
  sessionId!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
