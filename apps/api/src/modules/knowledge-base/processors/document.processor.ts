/**
 * DocumentProcessor — BullMQ processor for async document processing.
 *
 * Registered against QUEUES.DOCUMENT_PROCESSING ('document-processing').
 * Each job carries: { documentId, tenantId, s3Key, mimeType, sourceUrl? }
 *
 * Processing pipeline:
 *  1. Update document status → PROCESSING
 *  2. Fetch file from S3 (or fetch URL for web scraping jobs)
 *  3. Route to the correct parser by MIME type
 *  4. Chunk the parsed text
 *  5. Batch-embed all chunks using OpenAI
 *  6. Bulk-store chunks in pgvector
 *  7. Update document: status=READY, chunkCount, processedAt
 *
 * On any error: update status=FAILED, store error message in metadata.
 */
import { Processor, Process } from '@nestjs/bull';
import { InjectRepository } from '@nestjs/typeorm';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { Repository } from 'typeorm';
import { Readable } from 'stream';

import { QUEUES } from '../../../jobs/jobs.module';
import { Document, DocumentStatus } from '../entities/document.entity';
import { StorageService } from '../../storage/storage.service';
import { EmbeddingService } from '../services/embedding.service';
import {
  VectorStoreService,
  ChunkWithEmbedding,
} from '../services/vector-store.service';
import { chunkText } from './chunker';

// Parsers
import { parsePdf } from './parsers/pdf.parser';
import { parseDocx } from './parsers/docx.parser';
import { parseXlsx } from './parsers/xlsx.parser';
import { parseCsv } from './parsers/csv.parser';
import { parseTxt } from './parsers/txt.parser';
import { parseUrl } from './parsers/web.parser';

export interface DocumentProcessingJobData {
  documentId: string;
  tenantId: string;
  /** S3 key of the uploaded file — null for URL scraping jobs */
  s3Key: string | null;
  /** MIME type of the file (e.g. 'application/pdf') */
  mimeType: string;
  /** Source URL — only set for web scraping jobs */
  sourceUrl?: string;
}

/** Maps MIME types to parser functions */
const MIME_TO_PARSER: Record<string, (buffer: Buffer) => Promise<string>> = {
  'application/pdf': parsePdf,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    parseDocx,
  'application/msword': parseDocx,
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
    parseXlsx,
  'application/vnd.ms-excel': parseXlsx,
  'text/csv': parseCsv,
  'text/plain': parseTxt,
  'text/markdown': parseTxt,
};

/** Read a Node.js Readable stream into a Buffer */
async function streamToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(
      Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array),
    );
  }
  return Buffer.concat(chunks);
}

@Processor(QUEUES.DOCUMENT_PROCESSING)
export class DocumentProcessor {
  private readonly logger = new Logger(DocumentProcessor.name);

  constructor(
    @InjectRepository(Document)
    private readonly documentRepository: Repository<Document>,
    private readonly storageService: StorageService,
    private readonly embeddingService: EmbeddingService,
    private readonly vectorStore: VectorStoreService,
  ) {}

  @Process('process-document')
  async handleProcessDocument(
    job: Job<DocumentProcessingJobData>,
  ): Promise<void> {
    const { documentId, tenantId, s3Key, mimeType, sourceUrl } = job.data;

    this.logger.log(
      `[job ${job.id}] Processing document ${documentId} (${mimeType})`,
    );

    // ── Step 1: Mark as PROCESSING ─────────────────────────────────────────
    await this.documentRepository.update(documentId, {
      status: DocumentStatus.PROCESSING,
    });
    await job.progress(5);

    try {
      // ── Step 2: Fetch content ───────────────────────────────────────────
      let parsedText: string;

      if (mimeType === 'text/html' && sourceUrl) {
        // Web scraping job — fetch and parse URL directly
        this.logger.log(`[job ${job.id}] Scraping URL: ${sourceUrl}`);
        parsedText = await parseUrl(sourceUrl);
      } else if (s3Key) {
        // File upload job — download from S3 and parse
        this.logger.log(`[job ${job.id}] Downloading from S3: ${s3Key}`);
        const stream = await this.storageService.download(s3Key);
        const buffer = await streamToBuffer(stream);
        await job.progress(20);

        // ── Step 3: Parse ──────────────────────────────────────────────
        const parser = MIME_TO_PARSER[mimeType];
        if (!parser) {
          throw new Error(
            `Unsupported file type: ${mimeType}. ` +
              'Supported types: PDF, DOCX, XLSX, CSV, TXT, Markdown.',
          );
        }

        this.logger.log(`[job ${job.id}] Parsing with ${mimeType} parser`);
        parsedText = await parser(buffer);
      } else {
        throw new Error(
          'Job data is invalid: must have either s3Key or sourceUrl',
        );
      }

      await job.progress(35);

      if (!parsedText || parsedText.trim().length < 10) {
        throw new Error(
          'Document parsed to empty or near-empty text — nothing to index',
        );
      }

      this.logger.log(`[job ${job.id}] Parsed ${parsedText.length} characters`);

      // ── Step 4: Chunk ───────────────────────────────────────────────────
      const chunks = chunkText(parsedText, documentId, tenantId);
      this.logger.log(`[job ${job.id}] Created ${chunks.length} chunks`);
      await job.progress(45);

      // ── Step 5: Embed ───────────────────────────────────────────────────
      this.logger.log(`[job ${job.id}] Embedding ${chunks.length} chunks`);
      const texts = chunks.map((c) => c.content);
      const embeddings = await this.embeddingService.embedBatch(texts);
      await job.progress(75);

      // ── Step 6: Store chunks in pgvector ────────────────────────────────
      const chunksWithEmbeddings: ChunkWithEmbedding[] = chunks.map(
        (chunk, i) => ({
          chunk,
          embedding: embeddings[i].embedding,
          embeddingModel: embeddings[i].model,
          // Rough token count estimate: ~0.75 tokens per character
          tokenCount: Math.ceil(chunk.content.length * 0.75),
        }),
      );

      await this.vectorStore.storeChunks(chunksWithEmbeddings);
      await job.progress(90);

      // ── Step 7: Update document record ──────────────────────────────────
      const actualChunkCount =
        await this.vectorStore.countByDocumentId(documentId);

      await this.documentRepository.update(documentId, {
        status: DocumentStatus.READY,
        chunkCount: actualChunkCount,
        processedAt: new Date(),
        content: parsedText.slice(0, 10_000), // Store first 10k chars for preview
        metadata: {
          wordCount: parsedText.split(/\s+/).length,
          charCount: parsedText.length,
        },
      });

      await job.progress(100);
      this.logger.log(
        `[job ${job.id}] Document ${documentId} processed successfully ` +
          `— ${actualChunkCount} chunks stored`,
      );
    } catch (err: unknown) {
      const message = (err as Error).message;
      this.logger.error(
        `[job ${job.id}] Failed to process document ${documentId}: ${message}`,
        (err as Error).stack,
      );

      // Mark as FAILED and store the error for UI display
      await this.documentRepository.update(documentId, {
        status: DocumentStatus.FAILED,
        metadata: {
          processingError: message,
          failedAt: new Date().toISOString(),
        },
      });

      throw err; // Re-throw so BullMQ records the job as failed
    }
  }
}
