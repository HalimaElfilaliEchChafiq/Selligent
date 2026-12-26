/**
 * OpenAI Provider — full implementation of AiProvider using the openai SDK.
 *
 * Features:
 *  - Streaming chat completions via AsyncGenerator<StreamChunk>
 *  - Structured JSON output via response_format: json_object + Zod validation
 *  - Token counting via js-tiktoken (cl100k_base)
 *  - Circuit breaker: 3 consecutive failures → 60s cooldown
 *  - Embedding via text-embedding-3-small
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { ZodSchema } from 'zod';
import { encodingForModel } from 'js-tiktoken';

import {
  AiProvider,
  GenerateParams,
  StreamChunk,
  ToolCall,
} from './ai-provider.interface';

const CIRCUIT_BREAKER_THRESHOLD = 3;
const CIRCUIT_BREAKER_COOLDOWN_MS = 60_000;

@Injectable()
export class OpenAiProvider implements AiProvider {
  readonly name = 'OpenAI';
  readonly models = ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'o1-mini'];

  private readonly logger = new Logger(OpenAiProvider.name);
  private readonly client: OpenAI | null;
  private readonly hasApiKey: boolean;

  // Circuit breaker state
  private modelOverride: string | undefined;
  private embeddingModel = 'text-embedding-3-small';
  private consecutiveFailures = 0;
  private circuitOpenedAt: number | null = null;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY') ?? '';
    this.hasApiKey = apiKey.trim().length > 0;
    this.client = this.hasApiKey
      ? new OpenAI({
          apiKey,
          baseURL:
            this.configService.get<string>('OPENAI_BASE_URL') || undefined,
        })
      : null;
    this.modelOverride =
      this.configService.get<string>('OPENAI_MODEL_OVERRIDE') || undefined;
    this.embeddingModel =
      this.configService.get<string>('EMBEDDING_MODEL') ||
      'text-embedding-3-small';

    if (!this.hasApiKey) {
      this.logger.warn('OPENAI_API_KEY not set — OpenAI provider is disabled');
    }
  }

  // ─── Circuit Breaker ────────────────────────────────────────────────────────

  private isCircuitOpen(): boolean {
    if (this.circuitOpenedAt === null) return false;
    if (Date.now() - this.circuitOpenedAt > CIRCUIT_BREAKER_COOLDOWN_MS) {
      this.logger.log('Circuit breaker reset — retrying OpenAI');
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
        `OpenAI circuit breaker OPEN after ${this.consecutiveFailures} failures. ` +
          `Will retry in ${CIRCUIT_BREAKER_COOLDOWN_MS / 1000}s`,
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
      yield { type: 'text', content: '[OpenAI provider not configured]' };
      yield { type: 'done' };
      return;
    }

    if (this.isCircuitOpen()) {
      throw new Error(
        'OpenAI circuit breaker is open — provider temporarily unavailable',
      );
    }

    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: params.systemPrompt },
      ...params.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    ];

    const tools: OpenAI.Chat.ChatCompletionTool[] | undefined =
      params.tools?.map((t) => ({
        type: 'function' as const,
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters as unknown as Record<string, unknown>,
        },
      }));

    try {
      const stream = await this.client.chat.completions.create({
        model: this.modelOverride || params.model || 'gpt-4o-mini',
        messages,
        tools,
        tool_choice: tools ? 'auto' : undefined,
        temperature: params.temperature ?? 0.7,
        max_tokens: params.maxTokens ?? 2048,
        response_format:
          params.responseFormat === 'json'
            ? { type: 'json_object' }
            : undefined,
        stream: true,
      });

      // Accumulate tool call arguments across chunks
      const toolCallAccumulators: Map<
        number,
        { id: string; name: string; argumentsRaw: string }
      > = new Map();

      let promptTokens = 0;
      let completionTokens = 0;

      for await (const chunk of stream) {
        const choice = chunk.choices[0];
        if (!choice) continue;

        const delta = choice.delta;

        // Text content
        if (delta.content) {
          yield { type: 'text', content: delta.content };
        }

        // Tool call streaming — accumulate argument JSON across chunks
        if (delta.tool_calls) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index;
            if (!toolCallAccumulators.has(idx)) {
              toolCallAccumulators.set(idx, {
                id: tc.id ?? `tool_${idx}`,
                name: tc.function?.name ?? '',
                argumentsRaw: '',
              });
            }
            const acc = toolCallAccumulators.get(idx)!;
            if (tc.id) acc.id = tc.id;
            if (tc.function?.name) acc.name = tc.function.name;
            if (tc.function?.arguments)
              acc.argumentsRaw += tc.function.arguments;
          }
        }

        // Usage stats (last chunk)
        if (chunk.usage) {
          promptTokens = chunk.usage.prompt_tokens ?? 0;
          completionTokens = chunk.usage.completion_tokens ?? 0;
        }

        // OpenAI sets finish_reason 'tool_calls'; some compatible servers
        // (Ollama) end with 'stop' instead, so also flush on any finish.
        if (choice.finish_reason && toolCallAccumulators.size > 0) {
          for (const [, acc] of toolCallAccumulators) {
            if (!acc.name) continue;
            let parsedArgs: Record<string, unknown> = {};
            try {
              parsedArgs = JSON.parse(acc.argumentsRaw) as Record<
                string,
                unknown
              >;
            } catch {
              this.logger.warn(
                `Failed to parse tool call arguments for ${acc.name}`,
              );
            }
            const toolCall: ToolCall = {
              id: acc.id,
              name: acc.name,
              arguments: parsedArgs,
            };
            yield { type: 'tool_call', toolCall };
          }
          toolCallAccumulators.clear();
        }
      }

      this.recordSuccess();
      yield { type: 'done', usage: { promptTokens, completionTokens } };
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
    if (!this.client) throw new Error('OpenAI provider not configured');

    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: params.systemPrompt },
      ...params.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    ];

    try {
      const response = await this.client.chat.completions.create({
        model: this.modelOverride || params.model || 'gpt-4o-mini',
        messages,
        temperature: params.temperature ?? 0,
        max_tokens: params.maxTokens ?? 1024,
        response_format: { type: 'json_object' },
      });

      const raw = response.choices[0]?.message?.content ?? '{}';
      const parsed = JSON.parse(raw) as unknown;
      this.recordSuccess();
      return schema.parse(parsed);
    } catch (err: unknown) {
      this.recordFailure();
      throw err;
    }
  }

  // ─── AiProvider: generateEmbedding ──────────────────────────────────────

  async generateEmbedding(text: string): Promise<number[]> {
    if (!this.client) return new Array<number>(1536).fill(0);

    const response = await this.client.embeddings.create({
      model: this.embeddingModel,
      ...(this.embeddingModel.startsWith('text-embedding-3') ||
      this.embeddingModel.startsWith('gemini-embedding')
        ? { dimensions: 1536 }
        : {}),
      input: text.slice(0, 8000),
    });

    const vector = response.data[0].embedding.slice(0, 1536);
    while (vector.length < 1536) vector.push(0);
    const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0)) || 1;
    return vector.map((v) => v / norm);
  }

  // ─── AiProvider: countTokens ─────────────────────────────────────────────

  countTokens(text: string): number {
    try {
      const enc = encodingForModel('gpt-4o');
      const tokens = enc.encode(text);
      const count = tokens.length;
      return count;
    } catch {
      // Fallback: approximate 0.75 tokens per character
      return Math.ceil(text.length * 0.75);
    }
  }
}
