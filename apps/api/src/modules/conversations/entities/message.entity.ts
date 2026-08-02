import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';
import { Conversation } from './conversation.entity';

export enum MessageRole {
  USER = 'user',
  ASSISTANT = 'assistant',
  SYSTEM = 'system',
}

export interface MessageMetadata {
  tokens?: number;
  model?: string;
  latencyMs?: number;
  ragChunksUsed?: string[];
  toolCalls?: Array<{
    name: string;
    arguments: Record<string, unknown>;
    result?: unknown;
  }>;
  [key: string]: unknown;
}

@Entity('messages')
@Index('idx_messages_conversation_id', ['conversationId'])
@Index('idx_messages_tenant_id', ['tenantId'])
@Index('idx_messages_created_at', ['createdAt'])
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  @Index('idx_messages_tenant_id_fk')
  tenantId!: string;

  @Column({ name: 'conversation_id', type: 'uuid' })
  @Index('idx_messages_conversation_id_fk')
  conversationId!: string;

  @Column({ name: 'role', type: 'enum', enum: MessageRole })
  role!: MessageRole;

  @Column({ name: 'content', type: 'text' })
  content!: string;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: MessageMetadata;

  @Column({ name: 'is_hidden', type: 'boolean', default: false })
  isHidden!: boolean;

  @Column({ name: 'parent_message_id', type: 'uuid', nullable: true })
  @Index('idx_messages_parent_message_id')
  parentMessageId!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => Conversation, (conversation) => conversation.messages, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'conversation_id' })
  conversation!: Conversation;
}
