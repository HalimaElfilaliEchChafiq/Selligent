import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';
import { Document } from './document.entity';

@Entity('document_chunks')
@Index('idx_document_chunks_document_id', ['documentId'])
@Index('idx_document_chunks_tenant_id', ['tenantId'])
export class DocumentChunk {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  @Index('idx_document_chunks_tenant_id_fk')
  tenantId!: string;

  @Column({ name: 'document_id', type: 'uuid' })
  @Index('idx_document_chunks_document_id_fk')
  documentId!: string;

  @Column({ name: 'content', type: 'text' })
  content!: string;

  @Column({
    name: 'embedding',
    type: 'vector',
    length: 1536,
  })
  embedding!: number[];

  @Column({ name: 'chunk_index', type: 'integer' })
  chunkIndex!: number;

  @Column({ name: 'token_count', type: 'integer', nullable: true })
  tokenCount!: number | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @Column({ name: 'start_char', type: 'integer', nullable: true })
  startChar!: number | null;

  @Column({ name: 'end_char', type: 'integer', nullable: true })
  endChar!: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => Document, (document) => document.chunks, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'document_id' })
  document!: Document;
}
