import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Prospect } from '../../prospects/entities/prospect.entity';
import { User } from '../../users/entities/user.entity';

export enum ConversationChannel {
  WEB = 'web',
  WHATSAPP = 'whatsapp',
  FACEBOOK = 'facebook',
  INSTAGRAM = 'instagram',
  TELEGRAM = 'telegram',
  EMAIL = 'email',
  SMS = 'sms',
  VOICE = 'voice',
}

export enum ConversationStatus {
  ACTIVE = 'active',
  CLOSED = 'closed',
  TRANSFERRED = 'transferred',
}

export interface ConversationMetadata {
  widgetSessionId?: string;
  visitorId?: string;
  ipAddress?: string;
  userAgent?: string;
  referrerUrl?: string;
  customData?: Record<string, unknown>;
  [key: string]: unknown;
}

@Entity('conversations')
@Index('idx_conversations_tenant_id', ['tenantId'])
@Index('idx_conversations_prospect_id', ['prospectId'])
@Index('idx_conversations_assigned_to_id', ['assignedToId'])
@Index('idx_conversations_status', ['status'])
@Index('idx_conversations_channel', ['channel'])
export class Conversation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  @Index('idx_conversations_tenant_id_fk')
  tenantId!: string;

  @Column({ name: 'prospect_id', type: 'uuid' })
  @Index('idx_conversations_prospect_id_fk')
  prospectId!: string;

  @Column({ name: 'assigned_to_id', type: 'uuid', nullable: true })
  @Index('idx_conversations_assigned_to_id_fk')
  assignedToId!: string | null;

  @Column({ name: 'channel', type: 'enum', enum: ConversationChannel })
  channel!: ConversationChannel;

  @Column({
    name: 'status',
    type: 'enum',
    enum: ConversationStatus,
    default: ConversationStatus.ACTIVE,
  })
  status!: ConversationStatus;

  @Column({ name: 'subject', type: 'varchar', length: 500, nullable: true })
  subject!: string | null;

  @Column({ name: 'ai_handled', type: 'boolean', default: true })
  aiHandled!: boolean;

  @Column({
    name: 'sentiment_score',
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  sentimentScore!: number | null;

  @Column({ name: 'summary', type: 'text', nullable: true })
  summary!: string | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: ConversationMetadata;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt!: Date | null;

  @Column({ name: 'first_response_at', type: 'timestamptz', nullable: true })
  firstResponseAt!: Date | null;

  @Column({ name: 'external_id', type: 'varchar', length: 255, nullable: true })
  externalId!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @ManyToOne(() => Prospect, (prospect) => prospect.conversations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'prospect_id' })
  prospect!: Prospect;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo!: User | null;

  @OneToMany('Message', 'conversation')
  messages!: unknown[];
}
