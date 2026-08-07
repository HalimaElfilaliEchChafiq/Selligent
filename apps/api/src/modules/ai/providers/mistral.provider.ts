/**
 * Mistral Provider — placeholder implementation.
 */
import { Injectable, Logger, NotImplementedException } from '@nestjs/common';
import { ZodSchema } from 'zod';
import {
  AiProvider,
  GenerateParams,
  StreamChunk,
} from './ai-provider.interface';

@Injectable()
export class MistralProvider implements AiProvider {
  readonly name = 'Mistral';
  readonly models = [
    'mistral-large-latest',
    'mistral-small-latest',
    'open-mixtral-8x22b',
  ];
  private readonly logger = new Logger(MistralProvider.name);

  constructor() {
    this.logger.warn('MistralProvider is a placeholder — not yet implemented');
  }

  async isAvailable(): Promise<boolean> {
    return false;
  }

  // eslint-disable-next-line require-yield
  async *generateResponse(
    _params: GenerateParams,
  ): AsyncGenerator<StreamChunk> {
    throw new NotImplementedException('Mistral provider not yet implemented');
  }

  async generateJson<T>(
    _params: GenerateParams,
    _schema: ZodSchema<T>,
  ): Promise<T> {
    throw new NotImplementedException('Mistral provider not yet implemented');
  }

  async generateEmbedding(_text: string): Promise<number[]> {
    throw new NotImplementedException('Mistral provider not yet implemented');
  }

  countTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }
}
