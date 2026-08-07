/**
 * VectorStoreService — pgvector insert and cosine similarity search.
 *
 * All operations use raw SQL via TypeORM DataSource because:
 *  1. TypeORM does not natively support the pgvector <=> operator
 *  2. Bulk INSERT with vector[] values requires manual parameter binding
 *
 * CRITICAL SECURITY REQUIREMENT:
 *  Every SELECT query includes WHERE tenant_id = $N to ensure strict
 *  tenant isolation. Never remove or bypass this filter.
 */
import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TextChunk } from '../processors/chunker';

export interface ChunkWithEmbedding {
  chunk: TextChunk;
  embedding: number[];
  embeddingModel: string;
  tokenCount?: number;
}

export interface SearchResult {
  id: string;
  documentId: string;
  tenantId: string;
  content: string;
  chunkIndex: number;
  metadata: Record<string, unknown>;
  similarity: number;
  startChar: number | null;
  endChar: number | null;
}

@Injectable()
export class VectorStoreService {
  private readonly logger = new Logger(VectorStoreService.name);

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Bulk-insert chunks with their embeddings into the document_chunks table.
   * Uses individual INSERTs inside a transaction — pgvector doesn't support
   * multi-row INSERT with heterogeneous vector literals easily in parameterized form.
   */
  async storeChunks(chunks: ChunkWithEmbedding[]): Promise<void> {
    if (chunks.length === 0) return;

    this.logger.log(`Storing ${chunks.length} chunks in pgvector`);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      for (const { chunk, embedding, embeddingModel, tokenCount } of chunks) {
        const { content, metadata } = chunk;
        const {
          documentId,
          tenantId,
          chunkIndex,
          startChar,
          endChar,
          approximatePage,
        } = metadata;

        // Format embedding as PostgreSQL vector literal: '[0.1,0.2,...]'
        const vectorLiteral = `[${embedding.join(',')}]`;

        await queryRunner.query(
          `INSERT INTO document_chunks
            (id, tenant_id, document_id, content, embedding, chunk_index,
             token_count, start_char, end_char, metadata, created_at)
           VALUES
            (gen_random_uuid(), $1, $2, $3, $4::vector, $5,
             $6, $7, $8, $9::jsonb, NOW())`,
          [
            tenantId,
            documentId,
            content,
            vectorLiteral,
            chunkIndex,
            tokenCount ?? null,
            startChar,
            endChar,
            JSON.stringify({
              approximatePage,
              embeddingModel,
              documentId,
              tenantId,
            }),
          ],
        );
      }

      await queryRunner.commitTransaction();
      this.logger.log(`Successfully stored ${chunks.length} chunks`);
    } catch (err) {
      await queryRunner.rollbackTransaction();
      this.logger.error(`Failed to store chunks: ${(err as Error).message}`);
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Cosine similarity search against pgvector.
   *
   * Uses the <=> operator (cosine distance). Similarity = 1 - cosine_distance.
   * Tenant ID is ALWAYS included in the WHERE clause for isolation.
   *
   * @param tenantId   The tenant to search within — NEVER omit this
   * @param embedding  Query vector (1536 dimensions)
   * @param topK       Maximum number of results to return
   * @param threshold  Minimum similarity score (0–1). Default: 0.7
   */
  async search(
    tenantId: string,
    embedding: number[],
    topK: number,
    threshold: number,
  ): Promise<SearchResult[]> {
    const vectorLiteral = `[${embedding.join(',')}]`;

    const rows = await this.dataSource.query<SearchResult[]>(
      `SELECT
         dc.id,
         dc.document_id AS "documentId",
         dc.tenant_id AS "tenantId",
         dc.content,
         dc.chunk_index AS "chunkIndex",
         dc.metadata,
         dc.start_char AS "startChar",
         dc.end_char AS "endChar",
         1 - (dc.embedding <=> $1::vector) AS similarity
       FROM document_chunks dc
       WHERE dc.tenant_id = $2
         AND (1 - (dc.embedding <=> $1::vector)) > $3
       ORDER BY dc.embedding <=> $1::vector
       LIMIT $4`,
      [vectorLiteral, tenantId, threshold, topK],
    );

    return rows;
  }

  /**
   * Delete all chunks belonging to a specific document.
   * Called when a document is deleted.
   */
  async deleteByDocumentId(documentId: string): Promise<number> {
    const result = await this.dataSource.query<{ count: string }[]>(
      `DELETE FROM document_chunks WHERE document_id = $1 RETURNING id`,
      [documentId],
    );

    const count = Array.isArray(result) ? result.length : 0;
    this.logger.log(`Deleted ${count} chunks for document ${documentId}`);
    return count;
  }

  /**
   * Count chunks belonging to a document.
   * Used to update the document's chunk_count field after processing.
   */
  async countByDocumentId(documentId: string): Promise<number> {
    const result = await this.dataSource.query<[{ count: string }]>(
      `SELECT COUNT(*)::int AS count FROM document_chunks WHERE document_id = $1`,
      [documentId],
    );
    return parseInt(String(result[0]?.count ?? '0'), 10);
  }
}
