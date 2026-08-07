/**
 * Claude (Anthropic) Provider — full implementation of AiProvider.
 *
 * Features:
 *  - Streaming via @anthropic-ai/sdk's .stream() API
 *  - Tool use via Claude's native tool_use support
 *  - JSON extraction via prompt-based wrapping (Claude doesn't have native JSON mode)
 *  - Token approximation (Claude tokenizer is not publicly available)
 *  - Same circuit breaker pattern as OpenAI provider
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import { ZodSchema } from 'zod';

import {
  AiProvider,
  GenerateParams,
  StreamChunk,
  ToolCall,
} from './ai-provider.interface';

const CIRCUIT_BREAKER_THRESHOLD = 3;
const CIRCUIT_BREAKER_COOLDOWN_MS = 60_000;

@Injectable()
export class ClaudeProvider implements AiProvider {
  readonly name = 'Claude';
  readonly models = [
    'claude-opus-4-5',
    'claude-sonnet-4-5',
    'claude-haiku-4-5',
    'claude-haiku-3-5',
  ];

  private readonly logger = new Logger(ClaudeProvider.name);
  private readonly client: Anthropic | null;
  private readonly hasApiKey: boolean;

  private consecutiveFailures = 0;
  private circuitOpenedAt: number | null = null;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('ANTHROPIC_API_KEY') ?? '';
    this.hasApiKey = apiKey.trim().length > 0;
    this.client = this.hasApiKey ? new Anthropic({ apiKey }) : null;

    if (!this.hasApiKey) {
      this.logger.warn(
        'ANTHROPIC_API_KEY not set — Claude provider is disabled',
      );
    }
  }

  // ─── Circuit Breaker ────────────────────────────────────────────────────────

  private isCircuitOpen(): boolean {
    if (this.circuitOpenedAt === null) return false;
    if (Date.now() - this.circuitOpenedAt > CIRCUIT_BREAKER_COOLDOWN_MS) {
      this.consecutiveFailures = 0;
      this.circuitOpenedAt = null;
      return false;
    }
    return true;
  }

  private recordFailure(): void {
    this.consecutiveFailures++;
    if (this.consecutiveFailures >= CIRCUIT_BREAKER_THRESHOLD) {
      this.circuitOpenedAt = Date.now();
      this.logger.error(
        `Claude circuit breaker OPEN after ${this.consecutiveFailures} failures`,
      );
    }
  }

  private recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.circuitOpenedAt = null;
  }

  // ─── AiProvider: isAvailable ─────────────────────────────────────────────

  async isAvailable(): Promise<boolean> {
    return this.hasApiKey && !this.isCircuitOpen();
  }

  // ─── AiProvider: generateResponse (streaming) ────────────────────────────

  async *generateResponse(params: GenerateParams): AsyncGenerator<StreamChunk> {
    if (!this.client) {
      yield { type: 'text', content: '[Claude provider not configured]' };
      yield { type: 'done' };
      return;
    }

    if (this.isCircuitOpen()) {
      throw new Error(
        'Claude circuit breaker is open — provider temporarily unavailable',
      );
    }

    // Claude uses separate system param — not inside the messages array
    const messages = params.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

    const tools: Anthropic.Tool[] | undefined = params.tools?.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters as Anthropic.Tool['input_schema'],
    }));

    try {
      const stream = await this.client.messages.stream({
        model: params.model || 'claude-haiku-4-5',
        system: params.systemPrompt,
        messages,
        tools,
        temperature: params.temperature ?? 0.7,
        max_tokens: params.maxTokens ?? 2048,
      });

      for await (const event of stream) {
        if (
          event.type === 'content_block_delta' &&
          event.delta.type === 'text_delta'
        ) {
          yield { type: 'text', content: event.delta.text };
        }

        if (
          event.type === 'content_block_stop' &&
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (event as any).content_block?.type === 'tool_use'
        ) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const block = (event as any).content_block as {
            id: string;
            name: string;
            input: Record<string, unknown>;
          };
          const toolCall: ToolCall = {
            id: block.id,
            name: block.name,
            arguments: block.input,
          };
          yield { type: 'tool_call', toolCall };
        }
      }

      const finalMessage = await stream.finalMessage();
      this.recordSuccess();

      yield {
        type: 'done',
        usage: {
          promptTokens: finalMessage.usage.input_tokens,
          completionTokens: finalMessage.usage.output_tokens,
        },
      };
    } catch (err: unknown) {
      this.recordFailure();
      throw err;
    }
  }

  // ─── AiProvider: generateJson ────────────────────────────────────────────

  async generateJson<T>(
    params: GenerateParams,
    schema: ZodSchema<T>,
  ): Promise<T> {
    if (!this.client) throw new Error('Claude provider not configured');

    // Claude doesn't have native JSON mode — instruct via prompt
    const jsonSystemPrompt =
      params.systemPrompt +
      '\n\nIMPORTANT: Your response MUST be valid JSON only. No markdown, no explanation. ' +
      'Respond with the JSON object directly.';

    const messages = params.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

    try {
      const response = await this.client.messages.create({
        model: params.model || 'claude-haiku-4-5',
        system: jsonSystemPrompt,
        messages,
        temperature: 0,
        max_tokens: params.maxTokens ?? 1024,
      });

      const rawContent = response.content[0];
      const raw = rawContent.type === 'text' ? rawContent.text : '{}';

      // Strip markdown code blocks if present
      const clean = raw
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      const parsed = JSON.parse(clean) as unknown;
      this.recordSuccess();
      return schema.parse(parsed);
    } catch (err: unknown) {
      this.recordFailure();
      throw err;
    }
  }

  // ─── AiProvider: generateEmbedding ──────────────────────────────────────

  async generateEmbedding(_text: string): Promise<number[]> {
    // Claude does not provide embedding models — callers should use OpenAI for embeddings
    this.logger.warn(
      'Claude does not support embeddings — returning zero vector',
    );
    return new Array(1536).fill(0);
  }

  // ─── AiProvider: countTokens ─────────────────────────────────────────────

  countTokens(text: string): number {
    // Claude's tokenizer is not publicly available — use character-based approximation
    // Claude 3 averages ~3.5 chars per token
    return Math.ceil(text.length / 3.5);
  }
}
