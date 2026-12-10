/**
 * RetrievalService — full semantic retrieval pipeline.
 *
 * Orchestrates: embed query → vector search → enrich with document name → return results.
 * This is the single entry point for any module that needs RAG (Retrieval-Augmented Generation).
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';

import { EmbeddingService } from './embedding.service';
import { VectorStoreService } from './vector-store.service';
import { Document } from '../entities/document.entity';

export interface RetrievalResult {
  /** The text content of the chunk */
  content: string;
  /** UUID of the source document */
  documentId: string;
  /** Display name of the source document */
  documentName: string;
  /** Position of this chunk within the document (0-indexed) */
  chunkIndex: number;
  /** Cosine similarity score (0–1, higher is more relevant) */
  similarity: number;
  /** Approximate page number within the source document */
  approximatePage: number;
  /** Character range within the original text */
  startChar: number | null;
  endChar: number | null;
}

@Injectable()
export class RetrievalService {
  private readonly logger = new Logger(RetrievalService.name);

  /**
   * Default minimum similarity. Depends on the embedding model: 0.65 suits
   * OpenAI text-embedding-3; multilingual local models such as bge-m3 score
   * lower overall (≈0.4). Override with RAG_SIMILARITY_THRESHOLD.
   */
  readonly defaultThreshold: number;

  constructor(
    private readonly embeddingService: EmbeddingService,
    private readonly vectorStore: VectorStoreService,
    @InjectRepository(Document)
    private readonly documentRepository: Repository<Document>,
    configService: ConfigService,
  ) {
    const fromEnv = parseFloat(
      configService.get<string>('RAG_SIMILARITY_THRESHOLD') ?? '',
    );
    this.defaultThreshold = Number.isFinite(fromEnv) ? fromEnv : 0.65;
  }

  /**
   * Run the full retrieval pipeline for a natural language query.
   *
   * Steps:
   *  1. Embed the query text into a 1536-dimensional vector
   *  2. Cosine similarity search against pgvector (tenant-isolated)
   *  3. Fetch document names for source attribution
   *  4. Return enriched results sorted by similarity (descending)
   *
   * @param tenantId  Owning tenant — ALL searches are scoped to this tenant
   * @param query     Natural language search query
   * @param topK      Maximum number of results (default: 5)
   * @param threshold Minimum similarity threshold (default: 0.7)
   */
  async retrieve(
    tenantId: string,
    query: string,
    topK = 5,
    threshold: number = this.defaultThreshold,
  ): Promise<RetrievalResult[]> {
    this.logger.debug(
      `Retrieving for tenant ${tenantId}: "${query.slice(0, 80)}..." (topK=${topK}, threshold=${threshold})`,
    );

    // 1. Embed the query
    const { embedding } = await this.embeddingService.embedText(query);

    // 2. Vector search (always tenant-scoped)
    const searchResults = await this.vectorStore.search(
      tenantId,
      embedding,
      topK,
      threshold,
    );

    if (searchResults.length === 0) {
      this.logger.debug('No results above similarity threshold');
      return [];
    }

    // 3. Fetch document names for source attribution
    const documentIds = [...new Set(searchResults.map((r) => r.documentId))];
    const documents = await this.documentRepository.find({
      where: { id: In(documentIds), tenantId },
      select: ['id', 'name'],
    });
    const docMap = new Map(documents.map((d) => [d.id, d.name]));

    // 4. Build enriched results
    return searchResults.map((result) => ({
      content: result.content,
      documentId: result.documentId,
      documentName: docMap.get(result.documentId) ?? 'Unknown Document',
      chunkIndex: result.chunkIndex,
      similarity: Math.round(result.similarity * 10000) / 10000, // 4 decimal places
      approximatePage: (result.metadata?.approximatePage as number) ?? 1,
      startChar: result.startChar,
      endChar: result.endChar,
    }));
  }
}
