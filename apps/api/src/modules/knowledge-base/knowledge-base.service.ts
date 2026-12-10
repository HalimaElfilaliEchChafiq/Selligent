/**
 * KnowledgeBaseService — orchestrates document lifecycle.
 *
 * Responsibilities:
 *  - Upload file → S3 → create Document record → enqueue processing job
 *  - Scrape URL → create Document record → enqueue processing job
 *  - List / get documents
 *  - Delete document (chunks from pgvector + file from S3 + soft-delete record)
 *  - Semantic search (delegates to RetrievalService)
 */
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';

import { QUEUES } from '../../jobs/jobs.module';
import { StorageService } from '../storage/storage.service';
import { RetrievalService } from './services/retrieval.service';
import { VectorStoreService } from './services/vector-store.service';
import {
  Document,
  DocumentStatus,
  DocumentType,
} from './entities/document.entity';
import { DocumentProcessingJobData } from './processors/document.processor';
import { ListDocumentsQueryDto } from './dto/list-documents-query.dto';
import { ScrapeUrlDto } from './dto/scrape-url.dto';
import { SearchQueryDto } from './dto/search-query.dto';

/** Maps MIME types to DocumentType enum values */
const MIME_TO_DOC_TYPE: Record<string, DocumentType> = {
  'application/pdf': DocumentType.PDF,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    DocumentType.DOCX,
  'application/msword': DocumentType.DOCX,
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
    DocumentType.MARKDOWN, // best fit
  'application/vnd.ms-excel': DocumentType.MARKDOWN,
  'text/csv': DocumentType.MARKDOWN,
  'text/plain': DocumentType.TXT,
  'text/markdown': DocumentType.MARKDOWN,
};

@Injectable()
export class KnowledgeBaseService {
  private readonly logger = new Logger(KnowledgeBaseService.name);

  constructor(
    @InjectRepository(Document)
    private readonly documentRepository: Repository<Document>,
    @InjectQueue(QUEUES.DOCUMENT_PROCESSING)
    private readonly documentQueue: Queue<DocumentProcessingJobData>,
    private readonly storageService: StorageService,
    private readonly retrievalService: RetrievalService,
    private readonly vectorStore: VectorStoreService,
  ) {}

  // ─── Upload ───────────────────────────────────────────────────────────────

  /**
   * Upload a file to S3, create a document record, and enqueue processing.
   *
   * @param file         Multer file object from the multipart request
   * @param tenantId     Tenant owning this document
   * @param uploadedById User performing the upload
   * @param nameOverride Optional display name (defaults to original filename)
   */
  async uploadDocument(
    file: Express.Multer.File,
    tenantId: string,
    uploadedById: string,
    nameOverride?: string,
  ): Promise<Document> {
    // Validate file type and size
    this.storageService.validateFile(file.mimetype, file.size);

    // Multer decodes multipart filenames as latin1, while browsers send UTF-8:
    // re-decode so "Présentation.pdf" is not stored as "PrÃ©sentation.pdf"
    const originalName = Buffer.from(file.originalname, 'latin1').toString(
      'utf8',
    );

    // Build tenant-scoped S3 key
    const s3Key = StorageService.buildKey(
      tenantId,
      'knowledge-base',
      originalName,
    );

    // Upload to S3
    this.logger.log(
      `Uploading document for tenant ${tenantId}: ${originalName}`,
    );
    await this.storageService.upload(
      file.buffer,
      s3Key,
      file.mimetype,
      tenantId,
    );

    // Create document record
    const docType = MIME_TO_DOC_TYPE[file.mimetype] ?? DocumentType.TXT;
    const document = this.documentRepository.create({
      tenantId,
      name: nameOverride || originalName,
      type: docType,
      status: DocumentStatus.PENDING,
      fileUrl: s3Key,
      fileSizeBytes: file.size,
      mimeType: file.mimetype,
      uploadedById,
      chunkCount: 0,
    });

    const saved = await this.documentRepository.save(document);

    // Enqueue processing job
    await this.documentQueue.add(
      'process-document',
      {
        documentId: saved.id,
        tenantId,
        s3Key,
        mimeType: file.mimetype,
      } satisfies DocumentProcessingJobData,
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      },
    );

    this.logger.log(`Document ${saved.id} created and queued for processing`);

    return saved;
  }

  // ─── Scrape URL ───────────────────────────────────────────────────────────

  /**
   * Scrape a URL and index its content.
   * Creates a document record and enqueues a processing job with mimeType=text/html.
   */
  async scrapeUrl(
    dto: ScrapeUrlDto,
    tenantId: string,
    uploadedById: string,
  ): Promise<Document> {
    const document = this.documentRepository.create({
      tenantId,
      name: dto.name || dto.url,
      type: DocumentType.URL,
      status: DocumentStatus.PENDING,
      sourceUrl: dto.url,
      uploadedById,
      chunkCount: 0,
    });

    const saved = await this.documentRepository.save(document);

    await this.documentQueue.add(
      'process-document',
      {
        documentId: saved.id,
        tenantId,
        s3Key: null,
        mimeType: 'text/html',
        sourceUrl: dto.url,
      } satisfies DocumentProcessingJobData,
      { attempts: 2 },
    );

    this.logger.log(`URL scraping job queued for ${dto.url} (doc ${saved.id})`);
    return saved;
  }

  // ─── List ─────────────────────────────────────────────────────────────────

  async listDocuments(
    tenantId: string,
    query: ListDocumentsQueryDto,
  ): Promise<{
    items: Document[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;

    const qb = this.documentRepository
      .createQueryBuilder('doc')
      .where('doc.tenant_id = :tenantId', { tenantId })
      .orderBy('doc.created_at', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (query.status) {
      qb.andWhere('doc.status = :status', { status: query.status });
    }

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, pageSize };
  }

  // ─── Get One ──────────────────────────────────────────────────────────────

  async getDocument(id: string, tenantId: string): Promise<Document> {
    const doc = await this.documentRepository.findOne({
      where: { id, tenantId },
    });

    if (!doc) {
      throw new NotFoundException({
        message: 'Document not found',
        error: 'DOCUMENT_NOT_FOUND',
      });
    }

    return doc;
  }

  // ─── Delete ───────────────────────────────────────────────────────────────

  /**
   * Delete a document and all associated data:
   *  1. Remove all chunks from pgvector
   *  2. Delete file from S3 (if exists)
   *  3. Soft-delete the document record
   */
  async deleteDocument(id: string, tenantId: string): Promise<void> {
    const doc = await this.getDocument(id, tenantId);

    // 1. Delete vector chunks
    const chunksDeleted = await this.vectorStore.deleteByDocumentId(id);
    this.logger.log(`Deleted ${chunksDeleted} chunks for document ${id}`);

    // 2. Delete from S3
    if (doc.fileUrl) {
      try {
        await this.storageService.delete(doc.fileUrl);
      } catch (err: unknown) {
        // Log but don't fail — file may have already been deleted
        this.logger.warn(
          `Could not delete S3 file ${doc.fileUrl}: ${(err as Error).message}`,
        );
      }
    }

    // 3. Soft-delete record
    await this.documentRepository.softDelete(id);
    this.logger.log(`Document ${id} deleted`);
  }

  // ─── Search ───────────────────────────────────────────────────────────────

  async search(tenantId: string, dto: SearchQueryDto) {
    if (!dto.query || dto.query.trim().length < 3) {
      throw new BadRequestException(
        'Search query must be at least 3 characters',
      );
    }

    return this.retrievalService.retrieve(
      tenantId,
      dto.query,
      dto.topK ?? 5,
      dto.threshold, // undefined → RAG_SIMILARITY_THRESHOLD default
    );
  }
}
