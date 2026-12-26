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
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';

import { Conversation } from '../conversations/entities/conversation.entity';
import { Prospect } from '../prospects/entities/prospect.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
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
import { SAVE_CONTACT_INFO_TOOL } from './tools/save-contact-info.tool';
import { CHECK_AVAILABILITY_TOOL } from './tools/check-availability.tool';

/** All tools available to the sales agent */
const AGENT_TOOLS = [
  SAVE_CONTACT_INFO_TOOL,
  SEARCH_PRODUCTS_TOOL,
  CREATE_QUOTE_TOOL,
  CHECK_AVAILABILITY_TOOL,
  BOOK_APPOINTMENT_TOOL,
  TRANSFER_TO_HUMAN_TOOL,
];

interface ToolReport {
  tool: string;
  success: boolean;
  message: string;
  data?: unknown;
}

/** Max model ↔ tools round trips for one visitor message */
const MAX_TOOL_ROUNDS = 3;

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

import { dateHints, extractContact } from './services/message-hints';
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepo: Repository<Conversation>,
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    private readonly retrieval: RetrievalService,
    private readonly modelRouter: ModelRouterService,
    private readonly promptService: PromptService,
    private readonly memory: MemoryService,
    private readonly moderation: ModerationService,
    private readonly scoring: ScoringService,
    private readonly toolExecutor: ToolExecutorService,
    private readonly config: ConfigService,
  ) {}

  /**
   * How the agent uses tools:
   *  - native:  one model call with the tools attached (best with GPT/Claude)
   *  - planner: a short, dedicated "which action?" call first, then the
   *             answer. Small local models (7-8B) ignore tools hidden behind
   *             a long sales prompt, but pick them reliably this way.
   * Default: planner when OPENAI_BASE_URL points to a local/compatible server.
   */
  private get toolMode(): 'native' | 'planner' {
    const mode = this.config.get<string>('AI_TOOL_MODE');
    if (mode === 'native' || mode === 'planner') return mode;
    return this.config.get<string>('OPENAI_BASE_URL') ? 'planner' : 'native';
  }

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
        this.detectLanguage(sanitized) === 'fr'
          ? 'Votre message contient des instructions que je ne peux pas suivre. Pouvez-vous reformuler votre question ?'
          : 'Your message contains patterns that look like prompt injection attempts. ' +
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
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    const timezone = tenant?.timezone || 'UTC';
    const systemPrompt = this.promptService.build({
      tenantName,
      agentName,
      ragChunks,
      tenantRules,
      currentDate: this.describeNow(timezone),
      toolMode: this.toolMode,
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

    // ── Step 8: Stream AI response, running tools when needed ───────────────
    // Each tool result is fed back to the model, which then writes the final
    // answer itself, in the prospect's language.
    let fullResponseText = '';
    const executedToolCalls: Array<{
      name: string;
      arguments: Record<string, unknown>;
      result: unknown;
    }> = [];
    const usage = { promptTokens: 0, completionTokens: 0 };
    const llmMessages = [...messagesWithUser];
    const toolContext = {
      tenantId,
      conversationId,
      prospectId: conversation.prospectId,
      lastUserMessage: sanitized,
    };
    let answerSystemPrompt = systemPrompt;
    let followUpMessages: Array<{ role: 'user'; content: string }> | null =
      null;
    const planner = this.toolMode === 'planner';

    if (planner) {
      const planned = await this.planToolCalls(
        llmMessages,
        conversation.prospectId,
        timezone,
      );
      const reports = planned.length
        ? yield* this.runTools(planned, toolContext, executedToolCalls)
        : [];

      // A quote/booking asked before the email was known runs now
      const pending = await this.toolExecutor.getPendingAction(toolContext);
      if (
        pending &&
        !planned.some((c) => c.name === pending.name) &&
        (await this.toolExecutor.prospectHasEmail(toolContext))
      ) {
        this.logger.log(`Running pending action: ${pending.name}`);
        reports.push(
          ...(yield* this.runTools(
            [{ id: 'pending', ...pending }],
            toolContext,
            executedToolCalls,
          )),
        );
      }
      // Facts (amounts, links, dates) are written by code, not by the
      // model: a 7B model mixes up figures it reads in a long context
      const lang = this.detectLanguage(sanitized, tenant?.defaultLanguage);
      const confirmations = reports
        .map((r) => this.confirmationText(r, lang))
        .filter((t): t is string => Boolean(t));
      if (confirmations.length) {
        const block = confirmations.join('\n\n') + '\n\n';
        fullResponseText += block;
        yield { type: 'text', content: block };

        // The model only adds a short follow-up: a dedicated short prompt
        // keeps a small model from restating (and garbling) the figures
        answerSystemPrompt = this.followUpPrompt(
          agentName ?? 'the assistant',
          tenantName,
          confirmations,
          reports,
          lang,
        );
        followUpMessages = [{ role: 'user', content: sanitized }];
      }

      // Small models follow results best as plain sentences in the
      // instructions rather than as a fake prospect message
      if (reports.length && !followUpMessages) {
        answerSystemPrompt +=
          '\n\n## Actions already carried out for the last message\n' +
          reports
            .map(
              (r) =>
                `- ${r.success ? 'DONE' : 'NOT DONE'} (${r.tool}): ${r.message}`,
            )
            .join('\n') +
          (confirmations.length
            ? '\nA confirmation with the exact amounts, dates and links has ALREADY been shown to the ' +
              'prospect just above your reply. Do NOT repeat any amount, date, number or link. Write at ' +
              'most two short sentences: the next step or one qualification question.'
            : '\nBase your answer on these results. Never give an amount, date or link that is not in ' +
              'them, never say an action is in progress when it is done, never mention tools or systems.');
      }
    }

    const rounds = planner ? 0 : MAX_TOOL_ROUNDS;
    for (let round = 0; round <= rounds; round++) {
      const pendingToolCalls: ToolCall[] = [];
      let roundText = '';
      const stream = this.modelRouter.route(taskType, {
        systemPrompt: answerSystemPrompt,
        messages: followUpMessages ?? llmMessages,
        // Planner mode or last round: no tools, the model must answer
        tools: round < rounds ? AGENT_TOOLS : undefined,
        temperature: 0.4,
        maxTokens: 1024,
      });

      for await (const chunk of stream) {
        if (chunk.type === 'text') {
          roundText += chunk.content;
          fullResponseText += chunk.content;
          yield chunk; // Forward text chunks to caller
        } else if (chunk.type === 'tool_call') {
          pendingToolCalls.push(chunk.toolCall);
        } else if (chunk.type === 'done' && chunk.usage) {
          usage.promptTokens += chunk.usage.promptTokens;
          usage.completionTokens += chunk.usage.completionTokens;
        }
      }

      if (!pendingToolCalls.length) break;

      // ── Step 9: Execute tool calls and give the results to the model ──────
      const reports = yield* this.runTools(
        pendingToolCalls,
        toolContext,
        executedToolCalls,
      );

      if (roundText.trim()) {
        llmMessages.push({ role: 'assistant', content: roundText });
        // Separate the next part of the answer from what was already sent
        yield { type: 'text', content: '\n\n' };
        fullResponseText += '\n\n';
      }
      llmMessages.push(this.toolResultsMessage(reports));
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
            arguments: tc.arguments,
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
  async getQualificationScore(conversationId: string, _tenantId: string) {
    const history = await this.memory.loadHistory(conversationId);
    return this.scoring.score(history);
  }

  // ─── Private Helpers ───────────────────────────────────────────────────────

  private followUpPrompt(
    agentName: string,
    tenantName: string,
    confirmations: string[],
    reports: ToolReport[],
    lang: 'fr' | 'en',
  ): string {
    const ok = (tool: string) =>
      reports.some((r) => r.tool === tool && r.success);
    const nextStep = ok('book_appointment')
      ? 'thank the customer and ask whether they have any other question'
      : ok('create_quote')
        ? 'suggest booking the free technical visit at their home and ask which day and time suits them'
        : ok('check_availability') ||
            reports.some((r) => r.tool === 'book_appointment' && !r.success)
          ? 'ask which of these slots suits them, or which other day'
          : ok('transfer_to_human')
            ? 'tell them politely that an advisor will follow up'
            : 'ask for their full name and email address so that the official quote can be sent';
    return (
      `You are ${agentName}, sales assistant for ${tenantName}, in a live website chat.\n` +
      'The customer has just been shown this message (already displayed right above your reply):\n' +
      '---\n' +
      confirmations.join('\n\n') +
      '\n---\n' +
      `Write one or two short sentences in ${lang === 'fr' ? 'French' : 'English'} (or in the language of the customer message) to ${nextStep}.\n` +
      'Rules: never repeat or change an amount, date, number, email or link; never offer a discount or another price; no greeting, no signature, ' +
      'no placeholders such as [Name], do not assume the customer gender (no Monsieur/Madame).'
    );
  }

  /** Very small heuristic: the confirmation follows the prospect's language */
  private detectLanguage(text: string, fallback?: string | null): 'fr' | 'en' {
    const words = text.toLowerCase().match(/[a-zàâçéèêëîïôûùüÿœ']+/g) ?? [];
    const fr = new Set([
      'je',
      'vous',
      'le',
      'la',
      'les',
      'un',
      'une',
      'des',
      'est',
      'pour',
      'et',
      'mon',
      'ma',
      'avec',
      'peut',
      'bonjour',
      'devis',
      'merci',
    ]);
    const en = new Set([
      'i',
      'you',
      'the',
      'a',
      'is',
      'for',
      'and',
      'my',
      'with',
      'can',
      'hello',
      'hi',
      'quote',
      'thanks',
      'please',
    ]);
    const scoreFr = words.filter((w) => fr.has(w)).length;
    const scoreEn = words.filter((w) => en.has(w)).length;
    if (scoreFr > scoreEn) return 'fr';
    if (scoreEn > scoreFr) return 'en';
    return (fallback ?? 'en').startsWith('fr') ? 'fr' : 'en';
  }

  /** Confirmation shown to the prospect, built from the tool data only. */
  private confirmationText(r: ToolReport, lang: 'fr' | 'en'): string | null {
    const fr = lang === 'fr';
    const money = (n: unknown, cur: unknown) =>
      `${Number(n).toLocaleString(fr ? 'fr-FR' : 'en-GB', { maximumFractionDigits: 2 })} ${typeof cur === 'string' ? cur : ''}`.trim();
    const d = (r.data ?? {}) as Record<string, any>;

    if (r.tool === 'create_quote' && r.success) {
      const lines = (d.lines ?? []) as Array<{
        product: string;
        quantity: number;
      }>;
      return [
        fr
          ? `✅ Devis ${d.quoteNumber} créé et envoyé en PDF à ${d.emailedTo}.`
          : `✅ Quote ${d.quoteNumber} created and emailed as a PDF to ${d.emailedTo}.`,
        ...lines.map((l) => `• ${l.quantity} × ${l.product}`),
        fr
          ? `Total : ${money(d.totalInclTax, d.currency)} TTC (${money(d.subtotalExclTax, d.currency)} HT)`
          : `Total: ${money(d.totalInclTax, d.currency)} incl. tax (${money(d.subtotalExclTax, d.currency)} excl. tax)`,
        fr
          ? `👉 Consulter et signer en ligne : ${d.viewUrl}`
          : `👉 View and sign online: ${d.viewUrl}`,
      ].join('\n');
    }
    if (r.tool === 'create_quote' && !r.success && d.priceEstimate) {
      const p = d.priceEstimate as { lines: string[]; totalInclTax: string };
      return [
        fr
          ? '💡 Estimation aux prix du catalogue :'
          : '💡 Estimate at catalogue prices:',
        ...p.lines.map(
          (l) => `• ${l.replace(' incl. tax', fr ? ' TTC' : ' incl. tax')}`,
        ),
        fr
          ? `Total : ${p.totalInclTax} TTC`
          : `Total: ${p.totalInclTax} incl. tax`,
      ].join('\n');
    }
    if (r.tool === 'book_appointment' && r.success) {
      return fr
        ? `📅 Rendez-vous confirmé : ${d.title}, ${d.when}` +
            (d.advisor ? ` avec ${d.advisor}` : '') +
            `. Un e-mail de confirmation a été envoyé à ${d.confirmationSentTo}.`
        : `📅 Appointment confirmed: ${d.title}, ${d.when}` +
            (d.advisor ? ` with ${d.advisor}` : '') +
            `. A confirmation email was sent to ${d.confirmationSentTo}.`;
    }
    if (r.tool === 'book_appointment' && !r.success && d.requested) {
      const alts = (d.alternatives ?? []) as string[];
      return (
        (fr
          ? `⚠️ Le créneau du ${d.requested} n'est plus disponible.`
          : `⚠️ The ${d.requested} slot is no longer available.`) +
        (alts.length
          ? (fr
              ? '\nCréneaux libres ce jour-là :\n'
              : '\nFree slots that day:\n') +
            alts
              .slice(0, 6)
              .map((x) => `• ${x}`)
              .join('\n')
          : fr
            ? ' Aucun autre créneau libre ce jour-là.'
            : ' No other free slot that day.')
      );
    }
    if (r.tool === 'check_availability' && r.success) {
      const slots = (d.freeSlots ?? []) as string[];
      if (!slots.length) return null;
      return (
        (fr ? '🗓️ Créneaux disponibles :\n' : '🗓️ Available slots:\n') +
        slots
          .slice(0, 6)
          .map((x) => `• ${x}`)
          .join('\n')
      );
    }
    if (r.tool === 'transfer_to_human' && r.success) {
      return fr
        ? '👤 Je transmets votre demande à un conseiller de l’équipe, qui vous répondra ici ou par e-mail dans les plus brefs délais.'
        : '👤 I am passing your request to an advisor from the team, who will reply here or by email shortly.';
    }
    return null;
  }

  /** Run tool calls (contact details first), yielding a result per tool. */
  private async *runTools(
    calls: ToolCall[],
    context: {
      tenantId: string;
      conversationId: string;
      prospectId: string;
      lastUserMessage?: string;
    },
    executed: Array<{
      name: string;
      arguments: Record<string, unknown>;
      result: unknown;
    }>,
  ): AsyncGenerator<StreamChunk, ToolReport[]> {
    const ordered = [...calls].sort(
      (a, b) =>
        Number(b.name === 'save_contact_info') -
        Number(a.name === 'save_contact_info'),
    );
    const reports: ToolReport[] = [];
    for (const toolCall of ordered) {
      try {
        const result = await this.toolExecutor.execute(toolCall, context);
        executed.push({
          name: toolCall.name,
          arguments: toolCall.arguments,
          result: result.data,
        });
        reports.push({
          tool: toolCall.name,
          success: result.success,
          message: result.message,
          data: result.data,
        });
        yield {
          type: 'tool_result',
          name: toolCall.name,
          success: result.success,
          data: result.data,
        };
      } catch (err: unknown) {
        this.logger.error(
          `Tool execution failed for "${toolCall.name}": ${(err as Error).message}`,
        );
        reports.push({
          tool: toolCall.name,
          success: false,
          message: `Technical error: ${(err as Error).message}`,
        });
      }
    }
    return reports;
  }

  private toolResultsMessage(reports: ToolReport[]) {
    return {
      role: 'user' as const,
      content:
        '[ACTION RESULTS — internal message from the system, not written by the prospect]\n' +
        reports.map((r) => JSON.stringify(r)).join('\n') +
        '\n[END OF ACTION RESULTS]\nThese actions have ALREADY been carried out. Using these ' +
        'results, answer the prospect in the language they used: give the exact figures, dates ' +
        'and links from the results. If an action failed, explain simply what is missing. ' +
        'Do not mention tools, systems or JSON.',
    };
  }

  /**
   * Planner mode: a short dedicated call that only decides which tools to
   * run for the latest prospect message.
   */
  private async planToolCalls(
    messages: Array<{ role: string; content: string }>,
    prospectId: string,
    timezone: string,
  ): Promise<ToolCall[]> {
    const prospect = await this.conversationRepo.manager.findOne(Prospect, {
      where: { id: prospectId },
    });
    const known = prospect
      ? [
          prospect.name && !prospect.name.startsWith('Visiteur')
            ? `name=${prospect.name}`
            : null,
          prospect.email ? `email=${prospect.email}` : null,
          prospect.phone ? `phone=${prospect.phone}` : null,
        ].filter(Boolean)
      : [];

    // Short context: small models lose track in long transcripts
    const last = messages[messages.length - 1];
    const transcript = messages
      .slice(-5, -1)
      .map((m) =>
        m.role === 'user'
          ? `CUSTOMER: ${m.content.slice(0, 500)}`
          : `ASSISTANT: ${m.content.slice(0, 250)}`,
      )
      .join('\n');

    const systemPrompt =
      'You decide which actions to run for a sales assistant, before it answers the customer. ' +
      'Look at the LAST customer message and call every tool needed now:\n' +
      '- save_contact_info: whenever the customer gives a name, email, phone, company or city that is not already known — always together with any other action\n' +
      '- create_quote: the customer asked for a quote/devis and the email is known or given now\n' +
      '- check_availability: the customer wants a meeting/visit but gave no precise time\n' +
      '- book_appointment: the customer asks for a meeting/visit at a precise day and time — start_datetime in local time, format YYYY-MM-DDTHH:mm, taken from the calendar below\n' +
      '- search_products: question about products, prices or options\n' +
      '- transfer_to_human: the customer asks for a human or is upset\n' +
      'If no action is needed, reply with the single word NONE.\n\n' +
      `Now: ${this.describeNow(timezone)}\n` +
      `Calendar (use it to convert relative dates): ${this.nextDays(timezone, 14)}\n` +
      `Already known about the customer: ${known.length ? known.join(', ') : 'nothing'}`;

    // Relative dates are computed by code: small models get them wrong
    const hints = dateHints(last?.content ?? '', timezone);

    const calls: ToolCall[] = [];
    try {
      const stream = this.modelRouter.route(TaskType.COMPLEX_CONVERSATION, {
        systemPrompt,
        messages: [
          {
            role: 'user',
            content:
              (transcript
                ? `Earlier in the conversation:\n${transcript}\n\n`
                : '') +
              `LAST CUSTOMER MESSAGE (decide for this one):\n${last?.content ?? ''}` +
              (hints.length
                ? `\n\nDates mentioned (computed, use them): ${hints.join('; ')}`
                : ''),
          },
        ],
        tools: AGENT_TOOLS,
        temperature: 0,
        maxTokens: 400,
      });
      for await (const chunk of stream) {
        if (chunk.type === 'tool_call') calls.push(chunk.toolCall);
      }
    } catch (err) {
      this.logger.warn(`Tool planning failed: ${(err as Error).message}`);
    }
    // Contact details typed in the message are saved even if the model
    // forgot to (the executor still checks they appear in the message).
    if (!calls.some((c) => c.name === 'save_contact_info')) {
      const contact = extractContact(last?.content ?? '');
      const missing = Object.fromEntries(
        Object.entries(contact).filter(
          ([k]) => !known.some((x) => String(x).startsWith(`${k}=`)),
        ),
      );
      if (Object.keys(missing).length > 0) {
        calls.unshift({
          id: 'auto-contact',
          name: 'save_contact_info',
          arguments: missing,
        });
      }
    }
    if (calls.length) {
      this.logger.log(`Planned tools: ${calls.map((c) => c.name).join(', ')}`);
    }
    return calls;
  }

  /** "Mon 2026-12-14, Tue 2026-12-15, ..." in the tenant time zone */
  private nextDays(timezone: string, count: number): string {
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      const d = new Date(Date.now() + i * 86_400_000);
      try {
        const day = new Intl.DateTimeFormat('en-GB', {
          timeZone: timezone,
          weekday: 'long',
        }).format(d);
        const iso = new Intl.DateTimeFormat('en-CA', {
          timeZone: timezone,
        }).format(d);
        out.push(`${day} ${iso}${i === 0 ? ' (today)' : ''}`);
      } catch {
        out.push(d.toISOString().slice(0, 10));
      }
    }
    return out.join(', ');
  }

  /** "Thursday 10 December 2026, 14:05 (Africa/Casablanca) — ISO date 2026-12-10" */
  private describeNow(timezone: string): string {
    const now = new Date();
    try {
      const human = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        dateStyle: 'full',
        timeStyle: 'short',
      }).format(now);
      const iso = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
      }).format(now);
      return `${human} (${timezone}) — ISO date ${iso}`;
    } catch {
      return now.toISOString();
    }
  }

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

    // Copy the score onto the prospect: CRM list, pipeline and analytics
    // read prospects.ai_score and metadata.bant
    const bant = {
      budget: score.budget.confirmed,
      authority: score.authority.confirmed,
      need: score.need.confirmed,
      timeline: score.timeline.confirmed,
    };
    await this.conversationRepo.manager
      .createQueryBuilder()
      .update(Prospect)
      .set({
        aiScore: score.total,
        lastContactedAt: new Date(),
        metadata: () =>
          `metadata || jsonb_build_object('bant', :bant::jsonb, 'bantSummary', :summary::text, 'bantRecommendation', :reco::text)`,
      })
      .where(
        'id = (SELECT prospect_id FROM conversations WHERE id = :cid) AND tenant_id = :tenantId',
        { cid: conversationId, tenantId },
      )
      .setParameters({
        bant: JSON.stringify(bant),
        summary: score.summary,
        reco: score.recommendation,
      })
      .execute();
  }
}
