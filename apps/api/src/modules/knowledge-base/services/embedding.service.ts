/**
 * EmbeddingService — generates vector embeddings using OpenAI's text-embedding-3-small.
 *
 * - Single text: embedText()
 * - Batch texts: embedBatch() — auto-batches in groups of 100
 * - Zero-vector fallback when OPENAI_API_KEY is not configured (dev mode)
 *
 * The embedding model name is returned alongside vectors so it can be stored
 * in chunk metadata, enabling future model migration without data loss.
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

const EMBEDDING_MODEL = 'text-embedding-3-small';
const EMBEDDING_DIMENSIONS = 1536;
const MAX_BATCH_SIZE = 100;

export interface EmbeddingResult {
  embedding: number[];
  model: string;
}

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private readonly client: OpenAI | null;
  private readonly hasApiKey: boolean;
  private model: string = EMBEDDING_MODEL;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY') ?? '';
    this.hasApiKey = apiKey.trim().length > 0;

    if (this.hasApiKey) {
      this.client = new OpenAI({
        apiKey,
        baseURL: this.configService.get<string>('OPENAI_BASE_URL') || undefined,
      });
      this.model =
        this.configService.get<string>('EMBEDDING_MODEL') || EMBEDDING_MODEL;
      this.logger.log(`EmbeddingService initialized — model: ${this.model}`);
    } else {
      this.client = null;
      this.logger.warn(
        'OPENAI_API_KEY not set — embedding service will return zero vectors (dev mode). ' +
          'Semantic search will not produce meaningful results.',
      );
    }
  }

  /** True when a real embedding provider is configured. */
  get isEnabled(): boolean {
    return this.hasApiKey && this.client !== null;
  }

  /**
   * nomic-embed-text is trained with task prefixes: without them, queries and
   * documents land in the same region and every similarity looks alike.
   */
  private withTaskPrefix(text: string, kind: 'query' | 'document'): string {
    if (!this.model.startsWith('nomic-embed')) return text;
    return `${kind === 'query' ? 'search_query' : 'search_document'}: ${text}`;
  }

  /**
   * Generate an embedding for a search query (a single text string).
   * Returns a zero vector if no API key is configured.
   */
  async embedText(text: string): Promise<EmbeddingResult> {
    if (!this.hasApiKey || !this.client) {
      return {
        embedding: new Array<number>(EMBEDDING_DIMENSIONS).fill(0),
        model: EMBEDDING_MODEL,
      };
    }

    const response = await this.client.embeddings.create({
      model: this.model,
      input: this.withTaskPrefix(text.slice(0, 8000), 'query'), // text-embedding-3-small max: 8191 tokens ≈ ~32k chars
      ...dimensionsParam(this.model),
    });

    return {
      embedding: fitDimensions(response.data[0].embedding),
      model: this.model,
    };
  }

  /**
   * Batch-embed multiple texts.
   * Automatically splits into groups of MAX_BATCH_SIZE to respect API limits.
   * Returns zero vectors for all items if no API key is configured.
   */
  async embedBatch(texts: string[]): Promise<EmbeddingResult[]> {
    // Batches always hold content to be searched (chunks, products)
    if (!this.hasApiKey || !this.client) {
      return texts.map(() => ({
        embedding: new Array<number>(EMBEDDING_DIMENSIONS).fill(0),
        model: EMBEDDING_MODEL,
      }));
    }

    const results: EmbeddingResult[] = [];

    // Process in batches of MAX_BATCH_SIZE
    for (let i = 0; i < texts.length; i += MAX_BATCH_SIZE) {
      const batch = texts
        .slice(i, i + MAX_BATCH_SIZE)
        .map((t) => this.withTaskPrefix(t.slice(0, 8000), 'document'));

      this.logger.debug(
        `Embedding batch ${Math.floor(i / MAX_BATCH_SIZE) + 1}/${Math.ceil(texts.length / MAX_BATCH_SIZE)} ` +
          `(${batch.length} texts)`,
      );

      const response = await this.client.embeddings.create({
        model: this.model,
        input: batch,
        ...dimensionsParam(this.model),
      });

      // Sort by index to ensure correct ordering
      const sorted = response.data.sort((a, b) => a.index - b.index);
      results.push(
        ...sorted.map((item) => ({
          embedding: fitDimensions(item.embedding),
          model: this.model,
        })),
      );
    }

    return results;
  }
}

function fitDimensions(vector: number[]): number[] {
  if (vector.length === EMBEDDING_DIMENSIONS) return vector;
  const cut = vector.slice(0, EMBEDDING_DIMENSIONS);
  while (cut.length < EMBEDDING_DIMENSIONS) cut.push(0);
  const norm = Math.sqrt(cut.reduce((sum, v) => sum + v * v, 0)) || 1;
  return cut.map((v) => v / norm);
}

function dimensionsParam(model: string): { dimensions?: number } {
  if (
    model.startsWith('text-embedding-3') ||
    model.startsWith('gemini-embedding')
  ) {
    return { dimensions: EMBEDDING_DIMENSIONS };
  }
  return {};
}
