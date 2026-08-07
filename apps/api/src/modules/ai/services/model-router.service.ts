/**
 * ModelRouterService — routes AI requests to the appropriate provider and model,
 * with automatic fallback if the primary fails.
 *
 * Routing table by TaskType:
 *   SIMPLE_QA           → gpt-4o-mini      (fallback: claude-haiku-4-5)
 *   COMPLEX_CONVERSATION → gpt-4o           (fallback: claude-sonnet-4-5)
 *   STRUCTURED_OUTPUT   → gpt-4o (JSON)    (fallback: gpt-4o-mini)
 *   EMBEDDING           → OpenAI only       (no fallback)
 *   SUMMARIZATION       → gpt-4o-mini      (fallback: claude-haiku-4-5)
 *   QUALIFICATION       → gpt-4o-mini      (fallback: claude-haiku-4-5)
 */
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ZodSchema } from 'zod';

import {
  AiProvider,
  GenerateParams,
  StreamChunk,
  TaskType,
  OPENAI_PROVIDER,
  CLAUDE_PROVIDER,
} from '../providers/ai-provider.interface';

interface RouteConfig {
  provider: AiProvider;
  model: string;
  fallbackProvider?: AiProvider;
  fallbackModel?: string;
}

@Injectable()
export class ModelRouterService {
  private readonly logger = new Logger(ModelRouterService.name);

  constructor(
    @Inject(OPENAI_PROVIDER) private readonly openai: AiProvider,
    @Inject(CLAUDE_PROVIDER) private readonly claude: AiProvider,
  ) {}

  private getRouteConfig(taskType: TaskType): RouteConfig {
    switch (taskType) {
      case TaskType.SIMPLE_QA:
        return {
          provider: this.openai,
          model: 'gpt-4o-mini',
          fallbackProvider: this.claude,
          fallbackModel: 'claude-haiku-4-5',
        };
      case TaskType.COMPLEX_CONVERSATION:
        return {
          provider: this.openai,
          model: 'gpt-4o',
          fallbackProvider: this.claude,
          fallbackModel: 'claude-sonnet-4-5',
        };
      case TaskType.STRUCTURED_OUTPUT:
        return {
          provider: this.openai,
          model: 'gpt-4o',
          fallbackProvider: this.openai,
          fallbackModel: 'gpt-4o-mini',
        };
      case TaskType.EMBEDDING:
        return { provider: this.openai, model: 'text-embedding-3-small' };
      case TaskType.SUMMARIZATION:
      case TaskType.QUALIFICATION:
        return {
          provider: this.openai,
          model: 'gpt-4o-mini',
          fallbackProvider: this.claude,
          fallbackModel: 'claude-haiku-4-5',
        };
    }
  }

  /**
   * Route a streaming request to the appropriate provider.
   * Falls back to the secondary provider if the primary fails or is unavailable.
   */
  async *route(
    taskType: TaskType,
    params: Omit<GenerateParams, 'model'>,
  ): AsyncGenerator<StreamChunk> {
    const config = this.getRouteConfig(taskType);
    const fullParams: GenerateParams = { ...params, model: config.model };

    const primaryAvailable = await config.provider.isAvailable();

    if (primaryAvailable) {
      try {
        yield* config.provider.generateResponse(fullParams);
        return;
      } catch (err: unknown) {
        this.logger.warn(
          `Primary provider ${config.provider.name} failed for ${taskType}: ${(err as Error).message}. ` +
            'Trying fallback...',
        );
      }
    } else {
      this.logger.warn(
        `Primary provider ${config.provider.name} is unavailable for ${taskType}`,
      );
    }

    // Fallback
    if (config.fallbackProvider && config.fallbackModel) {
      const fallbackAvailable = await config.fallbackProvider.isAvailable();
      if (fallbackAvailable) {
        this.logger.log(
          `Using fallback: ${config.fallbackProvider.name} / ${config.fallbackModel}`,
        );
        yield* config.fallbackProvider.generateResponse({
          ...params,
          model: config.fallbackModel,
        });
        return;
      }
    }

    throw new Error(
      `All providers failed for task type ${taskType}. Check API keys and provider availability.`,
    );
  }

  /**
   * Route a structured JSON generation request.
   */
  async routeJson<T>(
    taskType: TaskType,
    params: Omit<GenerateParams, 'model'>,
    schema: ZodSchema<T>,
  ): Promise<T> {
    const config = this.getRouteConfig(taskType);
    const fullParams: GenerateParams = {
      ...params,
      model: config.model,
      responseFormat: 'json',
    };

    const primaryAvailable = await config.provider.isAvailable();

    if (primaryAvailable) {
      try {
        return await config.provider.generateJson(fullParams, schema);
      } catch (err: unknown) {
        this.logger.warn(
          `Primary JSON provider ${config.provider.name} failed: ${(err as Error).message}. Trying fallback...`,
        );
      }
    }

    if (config.fallbackProvider && config.fallbackModel) {
      const fallbackAvailable = await config.fallbackProvider.isAvailable();
      if (fallbackAvailable) {
        return config.fallbackProvider.generateJson(
          { ...params, model: config.fallbackModel, responseFormat: 'json' },
          schema,
        );
      }
    }

    throw new Error(`All providers failed for structured output (${taskType})`);
  }

  /**
   * Generate an embedding — always uses OpenAI.
   */
  async embed(text: string): Promise<number[]> {
    return this.openai.generateEmbedding(text);
  }

  /**
   * Count tokens using the primary provider's tokenizer.
   */
  countTokens(text: string): number {
    return this.openai.countTokens(text);
  }
}
