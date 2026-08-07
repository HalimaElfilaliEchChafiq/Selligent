/**
 * Gemini Provider — placeholder implementation.
 * Full implementation pending when @google/generative-ai streaming API is stable.
 */
import { Injectable, Logger, NotImplementedException } from '@nestjs/common';
import { ZodSchema } from 'zod';
import {
  AiProvider,
  GenerateParams,
  StreamChunk,
} from './ai-provider.interface';

@Injectable()
export class GeminiProvider implements AiProvider {
  readonly name = 'Gemini';
  readonly models = ['gemini-2.0-flash', 'gemini-2.5-pro'];
  private readonly logger = new Logger(GeminiProvider.name);

  constructor() {
    this.logger.warn('GeminiProvider is a placeholder — not yet implemented');
  }

  async isAvailable(): Promise<boolean> {
    return false;
  }

  // eslint-disable-next-line require-yield
  async *generateResponse(
    _params: GenerateParams,
  ): AsyncGenerator<StreamChunk> {
    throw new NotImplementedException('Gemini provider not yet implemented');
  }

  async generateJson<T>(
    _params: GenerateParams,
    _schema: ZodSchema<T>,
  ): Promise<T> {
    throw new NotImplementedException('Gemini provider not yet implemented');
  }

  async generateEmbedding(_text: string): Promise<number[]> {
    throw new NotImplementedException('Gemini provider not yet implemented');
  }

  countTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }
}
