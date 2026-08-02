import { Entity, Column, Index, OneToMany } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

export enum DocumentStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  READY = 'ready',
  FAILED = 'failed',
}

export enum DocumentType {
  PDF = 'pdf',
  DOCX = 'docx',
  TXT = 'txt',
  HTML = 'html',
  MARKDOWN = 'markdown',
  URL = 'url',
  FAQ = 'faq',
}

export interface DocumentMetadata {
  pageCount?: number;
  wordCount?: number;
  language?: string;
  author?: string;
  tags?: string[];
  processingError?: string;
  customFields?: Record<string, unknown>;
  [key: string]: unknown;
}

@Entity('documents')
@Index('idx_documents_tenant_status', ['tenantId', 'status'])
@Index('idx_documents_type', ['type'])
export class Document extends BaseEntity {
  @Column({ name: 'name', type: 'varchar', length: 500 })
  name!: string;

  @Column({ name: 'type', type: 'enum', enum: DocumentType })
  type!: DocumentType;

  @Column({
    name: 'status',
    type: 'enum',
    enum: DocumentStatus,
    default: DocumentStatus.PENDING,
  })
  status!: DocumentStatus;

  @Column({ name: 'file_url', type: 'text', nullable: true })
  fileUrl!: string | null;

  @Column({ name: 'file_size_bytes', type: 'bigint', nullable: true })
  fileSizeBytes!: number | null;

  @Column({ name: 'mime_type', type: 'varchar', length: 100, nullable: true })
  mimeType!: string | null;

  @Column({ name: 'content', type: 'text', nullable: true })
  content!: string | null;

  @Column({ name: 'chunk_count', type: 'integer', default: 0 })
  chunkCount!: number;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: DocumentMetadata;

  @Column({ name: 'source_url', type: 'text', nullable: true })
  sourceUrl!: string | null;

  @Column({ name: 'processed_at', type: 'timestamptz', nullable: true })
  processedAt!: Date | null;

  @Column({ name: 'uploaded_by_id', type: 'uuid', nullable: true })
  @Index('idx_documents_uploaded_by_id')
  uploadedById!: string | null;

  @OneToMany('DocumentChunk', 'document')
  chunks!: unknown[];
}
