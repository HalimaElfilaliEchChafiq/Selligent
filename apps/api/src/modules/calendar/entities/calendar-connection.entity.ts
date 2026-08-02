import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';

export enum CalendarProvider {
  GOOGLE = 'google',
  OUTLOOK = 'outlook',
  APPLE = 'apple',
  CALDAV = 'caldav',
}

@Entity('calendar_connections')
@Index('idx_calendar_connections_user_id', ['userId'])
@Index('idx_calendar_connections_tenant_id', ['tenantId'])
export class CalendarConnection extends BaseEntity {
  @Column({ name: 'user_id', type: 'uuid' })
  @Index('idx_calendar_connections_user_id_fk')
  userId!: string;

  @Column({ name: 'provider', type: 'enum', enum: CalendarProvider })
  provider!: CalendarProvider;

  @Column({
    name: 'external_user_id',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  externalUserId!: string | null;

  @Column({ name: 'email', type: 'varchar', length: 255, nullable: true })
  email!: string | null;

  @Column({ name: 'access_token_encrypted', type: 'text' })
  accessTokenEncrypted!: string;

  @Column({ name: 'refresh_token_encrypted', type: 'text', nullable: true })
  refreshTokenEncrypted!: string | null;

  @Column({ name: 'token_expires_at', type: 'timestamptz', nullable: true })
  tokenExpiresAt!: Date | null;

  @Column({ name: 'scopes', type: 'text', array: true, default: [] })
  scopes!: string[];

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ name: 'last_synced_at', type: 'timestamptz', nullable: true })
  lastSyncedAt!: Date | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;
}
