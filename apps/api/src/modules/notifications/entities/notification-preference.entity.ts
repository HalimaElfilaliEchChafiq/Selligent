import { Entity, Column, Index, ManyToOne, JoinColumn, Unique } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { NotificationChannel, NotificationType } from './notification.entity';

export interface NotificationChannelPreference {
  enabled?: boolean;
  email?: boolean;
  sms?: boolean;
  whatsapp?: boolean;
  push?: boolean;
  inApp?: boolean;
}

/**
 * NotificationPreference entity — per-user, per-type channel opt-in/opt-out settings.
 * Composite unique on (user_id, type) ensures one preference row per notification type.
 */
@Entity('notification_preferences')
@Unique('uq_notification_prefs_user_type', ['userId', 'type'])
@Index('idx_notification_preferences_user_id', ['userId'])
@Index('idx_notification_preferences_tenant_id', ['tenantId'])
export class NotificationPreference extends BaseEntity {
  @Column({ name: 'user_id', type: 'uuid' })
  @Index('idx_notification_preferences_user_id_fk')
  userId!: string;

  @Column({
    name: 'type',
    type: 'enum',
    enum: NotificationType,
  })
  type!: NotificationType;

  @Column({ name: 'channels', type: 'jsonb', default: {} })
  channels!: NotificationChannelPreference;

  @Column({ name: 'is_enabled', type: 'boolean', default: true })
  isEnabled!: boolean;

  @Column({
    name: 'quiet_hours_start',
    type: 'varchar',
    length: 5,
    nullable: true,
  })
  quietHoursStart!: string | null;

  @Column({
    name: 'quiet_hours_end',
    type: 'varchar',
    length: 5,
    nullable: true,
  })
  quietHoursEnd!: string | null;

  @Column({ name: 'timezone', type: 'varchar', length: 50, nullable: true })
  timezone!: string | null;

  // ── Relations ──────────────────────────────────────────────────────────────
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;
}
