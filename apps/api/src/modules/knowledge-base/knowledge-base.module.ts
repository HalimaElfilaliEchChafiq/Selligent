/**
 * KnowledgeBaseModule — wires together the full RAG pipeline.
 *
 * Imports:
 *  - TypeOrmModule:  Document and DocumentChunk entity repositories
 *  - BullModule:     document-processing queue (already configured globally in JobsModule)
 *  - StorageModule:  StorageService for S3 upload/download/delete
 *  - JobsModule:     Ensures the global BullMQ Redis connection is available
 *
 * Providers:
 *  - DocumentProcessor:    BullMQ @Processor — async processing pipeline
 *  - EmbeddingService:     OpenAI text-embedding-3-small
 *  - VectorStoreService:   pgvector bulk insert + cosine search
 *  - RetrievalService:     Full RAG retrieval orchestration
 *  - KnowledgeBaseService: Document lifecycle management
 *
 * Exports:
 *  - KnowledgeBaseService  (used by the main knowledge-base controller)
 *  - RetrievalService      (used by the AI module for RAG-augmented generation)
 *  - EmbeddingService      (used by the AI module for standalone embedding)
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';

import { QUEUES, JobsModule } from '../../jobs/jobs.module';
import { StorageModule } from '../storage/storage.module';

import { Document } from './entities/document.entity';
import { DocumentChunk } from './entities/document-chunk.entity';

import { KnowledgeBaseController } from './knowledge-base.controller';
import { KnowledgeBaseService } from './knowledge-base.service';
import { DocumentProcessor } from './processors/document.processor';
import { EmbeddingService } from './services/embedding.service';
import { VectorStoreService } from './services/vector-store.service';
import { RetrievalService } from './services/retrieval.service';
import { FileValidationService } from '../../common/services/file-validation.service';

@Module({
  imports: [
    // ── Entity repositories ────────────────────────────────────────────────
    TypeOrmModule.forFeature([Document, DocumentChunk]),

    // ── BullMQ queue (registered globally in JobsModule; re-registering here
    //    is safe — NestJS deduplicates queue connections) ────────────────────
    BullModule.registerQueue({
      name: QUEUES.DOCUMENT_PROCESSING,
    }),

    // ── S3/MinIO storage ───────────────────────────────────────────────────
    StorageModule,

    // ── Global BullMQ Redis connection ─────────────────────────────────────
    JobsModule,
  ],
  controllers: [KnowledgeBaseController],
  providers: [
    DocumentProcessor,
    EmbeddingService,
    VectorStoreService,
    RetrievalService,
    KnowledgeBaseService,
    FileValidationService,
  ],
  exports: [KnowledgeBaseService, RetrievalService, EmbeddingService],
})
export class KnowledgeBaseModule {}
