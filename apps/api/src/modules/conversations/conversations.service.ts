/**
 * ConversationsService — conversation lifecycle and message persistence.
 *
 * Tenant isolation: every query includes tenantId in the WHERE clause.
 * AI processing is NOT done here — that's the gateway's responsibility.
 */
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  Conversation,
  ConversationChannel,
  ConversationStatus,
} from './entities/conversation.entity';
import { Message, MessageRole } from './entities/message.entity';
import { CreateConversationDto } from './dto/create-conversation.dto';
import {
  ListConversationsDto,
  GetMessagesDto,
} from './dto/list-conversations.dto';

@Injectable()
export class ConversationsService {
  private readonly logger = new Logger(ConversationsService.name);

  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,
  ) {}

  // ─── Create ────────────────────────────────────────────────────────────────

  async create(
    tenantId: string,
    dto: CreateConversationDto,
    createdById: string,
  ): Promise<Conversation> {
    const conversation = this.conversationRepo.create({
      tenantId,
      prospectId: dto.prospectId,
      channel: dto.channel,
      subject: dto.subject ?? null,
      status: ConversationStatus.ACTIVE,
      aiHandled: true,
      assignedToId: null,
    });

    const saved = await this.conversationRepo.save(conversation);
    this.logger.log(
      `Conversation ${saved.id} created for prospect ${dto.prospectId} (tenant ${tenantId})`,
    );
    return saved;
  }

  // ─── List ──────────────────────────────────────────────────────────────────

  async findAll(
    tenantId: string,
    query: ListConversationsDto,
  ): Promise<{
    items: Conversation[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;

    const qb = this.conversationRepo
      .createQueryBuilder('conv')
      .where('conv.tenant_id = :tenantId', { tenantId })
      .orderBy('conv.updatedAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (query.status) {
      qb.andWhere('conv.status = :status', { status: query.status });
    }
    if (query.channel) {
      qb.andWhere('conv.channel = :channel', { channel: query.channel });
    }
    if (query.assignedToId) {
      qb.andWhere('conv.assigned_to_id = :assignedToId', {
        assignedToId: query.assignedToId,
      });
    }
    if (query.search) {
      qb.andWhere('conv.subject ILIKE :search', {
        search: `%${query.search}%`,
      });
    }

    qb.leftJoin('conv.prospect', 'prospect').addSelect([
      'prospect.id',
      'prospect.name',
      'prospect.email',
      'prospect.company',
    ]);

    const [items, total] = await qb.getManyAndCount();

    // Last visible message of each conversation, for the inbox preview.
    if (items.length > 0) {
      const rows = (await this.messageRepo.query(
        `SELECT DISTINCT ON (conversation_id) conversation_id, content, created_at
         FROM messages
         WHERE conversation_id = ANY($1) AND is_hidden = false
         ORDER BY conversation_id, created_at DESC`,
        [items.map((c) => c.id)],
      )) as Array<{
        conversation_id: string;
        content: string;
        created_at: Date;
      }>;
      const last = new Map(rows.map((r) => [r.conversation_id, r]));
      for (const conv of items) {
        const row = last.get(conv.id);
        if (row) {
          Object.assign(conv, {
            lastMessage: row.content.slice(0, 140),
            lastMessageAt: row.created_at,
          });
        }
      }
    }
    return { items, total, page, pageSize };
  }

  // ─── Find one ──────────────────────────────────────────────────────────────

  async findById(id: string, tenantId: string): Promise<Conversation> {
    const conversation = await this.conversationRepo.findOne({
      where: { id, tenantId },
    });

    if (!conversation) {
      throw new NotFoundException({
        message: 'Conversation not found',
        error: 'CONVERSATION_NOT_FOUND',
      });
    }

    return conversation;
  }

  // ─── Messages ──────────────────────────────────────────────────────────────

  async addMessage(
    conversationId: string,
    tenantId: string,
    role: MessageRole,
    content: string,
    metadata: Message['metadata'] = {},
  ): Promise<Message> {
    const message = this.messageRepo.create({
      conversationId,
      tenantId,
      role,
      content,
      metadata,
      isHidden: false,
    });

    const saved = await this.messageRepo.save(message);

    // Touch the conversation's updatedAt so list ordering stays fresh
    await this.conversationRepo.update(conversationId, {});

    return saved;
  }

  async getMessages(
    conversationId: string,
    tenantId: string,
    query: GetMessagesDto,
  ): Promise<{ items: Message[]; total: number }> {
    // Validate access
    await this.findById(conversationId, tenantId);

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 50;

    const [items, total] = await this.messageRepo.findAndCount({
      where: { conversationId, isHidden: false },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    // Return in chronological order (oldest first for UI)
    return { items: items.reverse(), total };
  }

  /**
   * Load the most recent N messages for a conversation — used by gateway on join.
   */
  async getRecentMessages(
    conversationId: string,
    limit = 20,
  ): Promise<Message[]> {
    const messages = await this.messageRepo.find({
      where: { conversationId, isHidden: false },
      order: { createdAt: 'DESC' },
      take: limit,
    });
    return messages.reverse(); // chronological order
  }

  // ─── Lifecycle ────────────────────────────────────────────────────────────

  async close(conversationId: string, tenantId: string): Promise<Conversation> {
    const conversation = await this.findById(conversationId, tenantId);

    await this.conversationRepo.update(conversationId, {
      status: ConversationStatus.CLOSED,
      closedAt: new Date(),
    });

    this.logger.log(`Conversation ${conversationId} closed`);
    return { ...conversation, status: ConversationStatus.CLOSED };
  }

  async transfer(
    conversationId: string,
    tenantId: string,
    assignedToId: string,
  ): Promise<Conversation> {
    const conversation = await this.findById(conversationId, tenantId);

    await this.conversationRepo.update(conversationId, {
      status: ConversationStatus.TRANSFERRED,
      aiHandled: false,
      assignedToId,
    });

    this.logger.log(
      `Conversation ${conversationId} transferred to agent ${assignedToId}`,
    );
    return {
      ...conversation,
      status: ConversationStatus.TRANSFERRED,
      assignedToId,
    };
  }

  // ─── Human takeover ────────────────────────────────────────────────────────

  /**
   * A team member replies in the conversation. The AI stops answering
   * (status TRANSFERRED) until the conversation is handed back with resumeAi.
   */
  async addAgentReply(
    conversationId: string,
    tenantId: string,
    agent: { id: string; firstName?: string; lastName?: string },
    content: string,
  ): Promise<Message> {
    const conversation = await this.findById(conversationId, tenantId);
    if (conversation.status === ConversationStatus.CLOSED) {
      throw new BadRequestException({
        message: 'Conversation is closed',
        error: 'CONVERSATION_CLOSED',
      });
    }

    await this.conversationRepo.update(conversationId, {
      status: ConversationStatus.TRANSFERRED,
      aiHandled: false,
      assignedToId: conversation.assignedToId ?? agent.id,
    });

    const senderName =
      [agent.firstName, agent.lastName].filter(Boolean).join(' ').trim() ||
      'Conseiller';
    return this.addMessage(
      conversationId,
      tenantId,
      MessageRole.ASSISTANT,
      content.trim(),
      { sentBy: 'human', agentId: agent.id, senderName },
    );
  }

  /** True when a team member has taken over (the AI must not answer). */
  async isHumanHandled(
    conversationId: string,
    tenantId: string,
  ): Promise<boolean> {
    const conv = await this.conversationRepo.findOne({
      where: { id: conversationId, tenantId },
      select: ['id', 'status', 'aiHandled'],
    });
    return (
      !!conv &&
      conv.status === ConversationStatus.TRANSFERRED &&
      conv.aiHandled === false
    );
  }

  /** Hand the conversation back to the AI agent. */
  async resumeAi(
    conversationId: string,
    tenantId: string,
  ): Promise<Conversation> {
    const conversation = await this.findById(conversationId, tenantId);
    await this.conversationRepo.update(conversationId, {
      status: ConversationStatus.ACTIVE,
      aiHandled: true,
    });
    return {
      ...conversation,
      status: ConversationStatus.ACTIVE,
      aiHandled: true,
    };
  }

  // ─── Access validation ─────────────────────────────────────────────────────

  /**
   * Validate that a conversation belongs to the given tenant.
   * Used by the gateway before allowing room joins.
   */
  async validateAccess(
    conversationId: string,
    tenantId: string,
  ): Promise<boolean> {
    const count = await this.conversationRepo.count({
      where: { id: conversationId, tenantId },
    });
    return count > 0;
  }
}
