/**
 * AiService — main AI orchestration service.
 *
 * processMessage() pipeline:
 *  1. Sanitize + moderate user input
 *  2. Load conversation history (sliding window memory)
 *  3. Retrieve relevant KB chunks (RAG via pgvector)
 *  4. Build system prompt (template + RAG context + tenant rules)
 *  5. Route to appropriate model (streaming AsyncGenerator)
 *  6. Parse and execute tool calls
 *  7. Persist user + assistant messages
 *  8. Summarize if memory window exceeded
 *  9. Update BANT qualification score
 * 10. Return streaming chunks to caller
 *
 * Exported for use by ConversationsModule (SSE/WebSocket endpoint).
 */
import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Conversation } from '../conversations/entities/conversation.entity';
import { MessageRole } from '../conversations/entities/message.entity';
import {
  RetrievalService,
  RetrievalResult,
} from '../knowledge-base/services/retrieval.service';

import { ModelRouterService } from './services/model-router.service';
import { PromptService } from './services/prompt.service';
import { MemoryService } from './services/memory.service';
import { ModerationService } from './services/moderation.service';
import { ScoringService } from './services/scoring.service';
import { ToolExecutorService } from './services/tool-executor.service';

import {
  StreamChunk,
  TaskType,
  ToolCall,
} from './providers/ai-provider.interface';

import { CREATE_QUOTE_TOOL } from './tools/create-quote.tool';
import { BOOK_APPOINTMENT_TOOL } from './tools/book-appointment.tool';
import { SEARCH_PRODUCTS_TOOL } from './tools/search-products.tool';
import { TRANSFER_TO_HUMAN_TOOL } from './tools/transfer-to-human.tool';

/** All tools available to the sales agent */
const AGENT_TOOLS = [
  CREATE_QUOTE_TOOL,
  BOOK_APPOINTMENT_TOOL,
  SEARCH_PRODUCTS_TOOL,
  TRANSFER_TO_HUMAN_TOOL,
];

/** Number of RAG chunks to retrieve per message */
const RAG_TOP_K = 5;

export interface ProcessMessageParams {
  tenantId: string;
  conversationId: string;
  userMessage: string;
  /** Task type hint — defaults to COMPLEX_CONVERSATION */
  taskType?: TaskType;
  /** Optional tenant display name for prompt */
  tenantName?: string;
  /** Optional name the agent introduces itself with */
  agentName?: string;
  /** Optional tenant-specific rules/policies for prompt */
  tenantRules?: string;
}

export interface ProcessMessageResult {
  /** Full streamed response text */
  text: string;
  /** Tool calls that were executed */
  toolCallsExecuted: Array<{ name: string; result: unknown }>;
  /** Token usage */
  usage: { promptTokens: number; completionTokens: number };
  /** Current BANT qualification score (0-110) */
  qualificationScore?: number;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    private readonly retrieval: RetrievalService,
    private readonly modelRouter: ModelRouterService,
    private readonly promptService: PromptService,
    private readonly memory: MemoryService,
    private readonly moderation: ModerationService,
    private readonly scoring: ScoringService,
    private readonly toolExecutor: ToolExecutorService,
  ) {}

  /**
   * Process a user message through the full AI pipeline.
   * Returns an AsyncGenerator that yields text chunks as they stream in.
   *
   * Usage:
   *   const stream = aiService.processMessageStream(params);
   *   for await (const chunk of stream) { res.write(chunk); }
   */
  async *processMessageStream(
    params: ProcessMessageParams,
  ): AsyncGenerator<StreamChunk> {
    const {
      tenantId,
      conversationId,
      userMessage,
      taskType = TaskType.COMPLEX_CONVERSATION,
      tenantName = 'Selligent',
      agentName,
      tenantRules,
    } = params;

    // ── Step 1: Validate conversation exists and belongs to tenant ──────────
    const conversation = await this.conversationRepo.findOne({
      where: { id: conversationId, tenantId },
    });
    if (!conversation) {
      throw new NotFoundException(`Conversation ${conversationId} not found`);
    }

    // ── Step 2: Sanitize + moderate user input ──────────────────────────────
    const sanitized = this.moderation.sanitize(userMessage);

    if (this.moderation.detectPromptInjection(sanitized)) {
      throw new ForbiddenException(
        'Your message contains patterns that look like prompt injection attempts. ' +
          'Please rephrase your question.',
      );
    }

    // Run OpenAI moderation async — don't block on it
    const moderationCheck = this.moderation.moderate(sanitized);

    // ── Step 3: Load conversation history ───────────────────────────────────
    const history = await this.memory.loadHistory(conversationId);

    // ── Step 4: RAG retrieval ────────────────────────────────────────────────
    let ragChunks: RetrievalResult[] = [];
    try {
      ragChunks = await this.retrieval.retrieve(
        tenantId,
        sanitized,
        RAG_TOP_K,
        // threshold: RetrievalService default (RAG_SIMILARITY_THRESHOLD)
      );
      this.logger.debug(
        `RAG: retrieved ${ragChunks.length} chunks for: "${sanitized.slice(0, 60)}..."`,
      );
    } catch (err: unknown) {
      // RAG failure should not block the conversation
      this.logger.warn(`RAG retrieval failed: ${(err as Error).message}`);
    }

    // ── Step 5: Build system prompt ──────────────────────────────────────────
    const systemPrompt = this.promptService.build({
      tenantName,
      agentName,
      ragChunks,
      tenantRules,
    });

    // Append user message to history for the LLM call
    const messagesWithUser = [
      ...history,
      { role: 'user' as const, content: sanitized },
    ];

    // ── Step 6: Persist user message ─────────────────────────────────────────
    await this.memory.saveMessage(
      conversationId,
      tenantId,
      MessageRole.USER,
      sanitized,
      {
        ragChunksUsed: ragChunks.map((c) => c.documentId),
      },
    );

    // ── Step 7: Check moderation result ─────────────────────────────────────
    const modResult = await moderationCheck;
    if (modResult.flagged) {
      const refusalText =
        'I apologize, but I cannot respond to that message. ' +
        'Please keep our conversation professional and on-topic.';

      await this.memory.saveMessage(
        conversationId,
        tenantId,
        MessageRole.ASSISTANT,
        refusalText,
        { model: 'moderation-refusal' },
      );

      yield { type: 'text', content: refusalText };
      yield { type: 'done' };
      return;
    }

    // ── Step 8: Stream AI response ───────────────────────────────────────────
    let fullResponseText = '';
    const executedToolCalls: Array<{ name: string; result: unknown }> = [];
    let usage = { promptTokens: 0, completionTokens: 0 };
    const pendingToolCalls: ToolCall[] = [];

    const stream = this.modelRouter.route(taskType, {
      systemPrompt,
      messages: messagesWithUser,
      tools: AGENT_TOOLS,
      temperature: 0.7,
      maxTokens: 2048,
    });

    for await (const chunk of stream) {
      if (chunk.type === 'text') {
        fullResponseText += chunk.content;
        yield chunk; // Forward text chunks to caller
      } else if (chunk.type === 'tool_call') {
        pendingToolCalls.push(chunk.toolCall);
      } else if (chunk.type === 'done') {
        usage = chunk.usage ?? usage;
      }
    }

    // ── Step 9: Execute tool calls ───────────────────────────────────────────
    for (const toolCall of pendingToolCalls) {
      try {
        const result = await this.toolExecutor.execute(toolCall, {
          tenantId,
          conversationId,
          prospectId: conversation.prospectId,
        });

        executedToolCalls.push({ name: toolCall.name, result: result.data });

        // Yield tool result as a text message so caller can stream it
        yield { type: 'text', content: `\n\n${result.message}` };
        fullResponseText += `\n\n${result.message}`;
      } catch (err: unknown) {
        this.logger.error(
          `Tool execution failed for "${toolCall.name}": ${(err as Error).message}`,
        );
        const errorMsg = `I wasn't able to complete that action. Please try again or contact support.`;
        yield { type: 'text', content: `\n\n${errorMsg}` };
        fullResponseText += `\n\n${errorMsg}`;
      }
    }

    yield { type: 'done', usage };

    // ── Step 10: Persist assistant message ────────────────────────────────────
    if (fullResponseText.trim()) {
      await this.memory.saveMessage(
        conversationId,
        tenantId,
        MessageRole.ASSISTANT,
        fullResponseText,
        {
          tokens: usage.promptTokens + usage.completionTokens,
          ragChunksUsed: ragChunks.map((c) => c.documentId),
          toolCalls: executedToolCalls.map((tc) => ({
            name: tc.name,
            arguments: {},
            result: tc.result,
          })),
        },
      );
    }

    // ── Step 11: Memory summarization (async, non-blocking) ──────────────────
    this.memory.summarizeIfNeeded(conversationId).catch((err: unknown) => {
      this.logger.warn(`Memory summarization error: ${(err as Error).message}`);
    });

    // ── Step 12: Update BANT score (async, non-blocking) ─────────────────────
    this.updateQualificationScore(
      conversationId,
      tenantId,
      messagesWithUser,
    ).catch((err: unknown) => {
      this.logger.warn(`BANT scoring error: ${(err as Error).message}`);
    });
  }

  /**
   * Non-streaming version — collects the full response before returning.
   * Useful for internal calls (summarization, qualification).
   */
  async processMessage(
    params: ProcessMessageParams,
  ): Promise<ProcessMessageResult> {
    let text = '';
    const toolCallsExecuted: Array<{ name: string; result: unknown }> = [];
    let usage = { promptTokens: 0, completionTokens: 0 };

    for await (const chunk of this.processMessageStream(params)) {
      if (chunk.type === 'text') text += chunk.content;
      if (chunk.type === 'done') usage = chunk.usage ?? usage;
    }

    return { text, toolCallsExecuted, usage };
  }

  /**
   * Get the current BANT qualification score for a conversation.
   */
  async getQualificationScore(conversationId: string, tenantId: string) {
    const history = await this.memory.loadHistory(conversationId);
    return this.scoring.score(history);
  }

  // ─── Private Helpers ───────────────────────────────────────────────────────

  private async updateQualificationScore(
    conversationId: string,
    tenantId: string,
    messages: Array<{ role: string; content: string }>,
  ): Promise<void> {
    const score = await this.scoring.score(
      messages.map((m) => ({
        role: m.role as 'user' | 'assistant' | 'system',
        content: m.content,
      })),
    );

    // Store score in conversation metadata using raw JSONB merge
    // (TypeORM's deep partial typing rejects complex nested types in JSONB columns)
    await this.conversationRepo
      .createQueryBuilder()
      .update(Conversation)
      .set({ sentimentScore: score.total })
      .where('id = :id AND tenant_id = :tenantId', {
        id: conversationId,
        tenantId,
      })
      .execute();

    // Update JSONB metadata separately via raw SQL to avoid TypeORM type conflicts
    await this.conversationRepo.query(
      `UPDATE conversations
       SET metadata = metadata || jsonb_build_object('bantScore', $1::jsonb)
       WHERE id = $2 AND tenant_id = $3`,
      [JSON.stringify(score), conversationId, tenantId],
    );
  }
}
