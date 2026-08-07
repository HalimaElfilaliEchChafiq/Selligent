/**
 * MemoryService — sliding window conversation memory with LLM-based summarization.
 *
 * Strategy (per PROJECT_GUIDE Section 9.4):
 *  - Keep last 10 messages verbatim in context
 *  - When message count exceeds 10, summarize older messages via LLM
 *  - Store summary in conversation.summary field
 *  - Mark summarized messages as isHidden = true (excluded from future history loads)
 *  - Total context budget: ~7700 tokens
 *
 * History loading order: [system: summary] + [last N verbatim messages]
 */
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Conversation } from '../../conversations/entities/conversation.entity';
import {
  Message,
  MessageRole,
} from '../../conversations/entities/message.entity';
import { ChatMessage } from '../providers/ai-provider.interface';
import { ModelRouterService } from './model-router.service';
import { PromptService } from './prompt.service';
import { TaskType } from '../providers/ai-provider.interface';

const VERBATIM_WINDOW = 10; // Keep last N messages verbatim
const SUMMARIZE_AFTER = 10; // Summarize when we exceed this many non-hidden messages
const MAX_CONTEXT_TOKENS = 7700;

@Injectable()
export class MemoryService {
  private readonly logger = new Logger(MemoryService.name);

  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,
    private readonly modelRouter: ModelRouterService,
    private readonly promptService: PromptService,
  ) {}

  /**
   * Load conversation history as ChatMessage array for use in the prompt.
   *
   * Returns:
   *  1. If a summary exists: [{ role: 'system', content: '(Summary) ...' }]
   *  2. The last VERBATIM_WINDOW non-hidden messages
   */
  async loadHistory(conversationId: string): Promise<ChatMessage[]> {
    const conversation = await this.conversationRepo.findOne({
      where: { id: conversationId },
      select: ['id', 'summary'],
    });

    if (!conversation) return [];

    // Load recent non-hidden messages
    const messages = await this.messageRepo.find({
      where: { conversationId, isHidden: false },
      order: { createdAt: 'DESC' },
      take: VERBATIM_WINDOW,
    });

    // Reverse to get chronological order
    const chronological = messages.reverse();

    const history: ChatMessage[] = chronological.map((m) => ({
      role: m.role as 'user' | 'assistant' | 'system',
      content: m.content,
    }));

    // Prepend summary if it exists
    if (conversation.summary) {
      history.unshift({
        role: 'system',
        content: `[Previous conversation summary]: ${conversation.summary}`,
      });
    }

    return history;
  }

  /**
   * Save a new message to the conversation.
   */
  async saveMessage(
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

    return this.messageRepo.save(message);
  }

  /**
   * Summarize old messages if the conversation exceeds SUMMARIZE_AFTER messages.
   * Old messages are marked isHidden=true and a summary is stored in the conversation.
   */
  async summarizeIfNeeded(conversationId: string): Promise<void> {
    const totalMessages = await this.messageRepo.count({
      where: { conversationId, isHidden: false },
    });

    if (totalMessages <= SUMMARIZE_AFTER) return;

    this.logger.log(
      `Conversation ${conversationId} has ${totalMessages} messages — summarizing older ones`,
    );

    // Get messages to summarize (all but the last VERBATIM_WINDOW)
    const allMessages = await this.messageRepo.find({
      where: { conversationId, isHidden: false },
      order: { createdAt: 'ASC' },
    });

    const toSummarize = allMessages.slice(
      0,
      allMessages.length - VERBATIM_WINDOW,
    );
    if (toSummarize.length === 0) return;

    // Build ChatMessage array for the summarization prompt
    const chatMessages: ChatMessage[] = toSummarize.map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

    const summaryPromptText =
      this.promptService.buildSummaryPrompt(chatMessages);

    // Collect full summary from streaming response
    let summary = '';
    try {
      const stream = this.modelRouter.route(TaskType.SUMMARIZATION, {
        systemPrompt: 'You are a conversation summarization assistant.',
        messages: [{ role: 'user', content: summaryPromptText }],
        temperature: 0,
        maxTokens: 500,
      });

      for await (const chunk of stream) {
        if (chunk.type === 'text') summary += chunk.content;
      }
    } catch (err: unknown) {
      this.logger.error(`Summarization failed: ${(err as Error).message}`);
      return; // Don't fail the conversation — just skip summarization this round
    }

    // Store summary and hide old messages
    await this.conversationRepo.update(conversationId, { summary });
    await this.messageRepo.update(
      toSummarize.map((m) => m.id),
      { isHidden: true },
    );

    this.logger.log(
      `Summarized ${toSummarize.length} messages for conversation ${conversationId}`,
    );
  }

  /**
   * Estimate the total token count of the conversation history.
   * Used for context budget enforcement.
   */
  estimateTokenCount(history: ChatMessage[]): number {
    const text = history.map((m) => m.content).join(' ');
    return this.modelRouter.countTokens(text);
  }

  /**
   * Trim history to fit within the token budget.
   * Removes oldest messages first until within budget.
   */
  trimToTokenBudget(
    history: ChatMessage[],
    budgetTokens = MAX_CONTEXT_TOKENS,
  ): ChatMessage[] {
    let trimmed = [...history];
    while (
      trimmed.length > 1 &&
      this.estimateTokenCount(trimmed) > budgetTokens
    ) {
      // Remove the oldest non-system message
      const firstNonSystem = trimmed.findIndex((m) => m.role !== 'system');
      if (firstNonSystem === -1) break;
      trimmed = [
        ...trimmed.slice(0, firstNonSystem),
        ...trimmed.slice(firstNonSystem + 1),
      ];
    }
    return trimmed;
  }
}
