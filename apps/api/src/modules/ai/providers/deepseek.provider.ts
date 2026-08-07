/**
 * DeepSeek Provider — placeholder implementation.
 * Note: DeepSeek uses an OpenAI-compatible API — this will be trivial to implement
 * by reusing OpenAI SDK with a custom baseURL: 'https://api.deepseek.com'
 */
import { Injectable, Logger, NotImplementedException } from '@nestjs/common';
import { ZodSchema } from 'zod';
import {
  AiProvider,
  GenerateParams,
  StreamChunk,
} from './ai-provider.interface';

@Injectable()
export class DeepSeekProvider implements AiProvider {
  readonly name = 'DeepSeek';
  readonly models = ['deepseek-chat', 'deepseek-reasoner'];
  private readonly logger = new Logger(DeepSeekProvider.name);

  constructor() {
    this.logger.warn(
      'DeepSeekProvider is a placeholder — will use OpenAI-compatible API with DEEPSEEK_API_KEY',
    );
  }

  async isAvailable(): Promise<boolean> {
    return false;
  }

  // eslint-disable-next-line require-yield
  async *generateResponse(
    _params: GenerateParams,
  ): AsyncGenerator<StreamChunk> {
    throw new NotImplementedException('DeepSeek provider not yet implemented');
  }

  async generateJson<T>(
    _params: GenerateParams,
    _schema: ZodSchema<T>,
  ): Promise<T> {
    throw new NotImplementedException('DeepSeek provider not yet implemented');
  }

  async generateEmbedding(_text: string): Promise<number[]> {
    throw new NotImplementedException('DeepSeek provider not yet implemented');
  }

  countTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }
}
