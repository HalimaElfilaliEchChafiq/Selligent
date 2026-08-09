import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from 'typeorm';
import { Prospect } from '../../prospects/entities/prospect.entity';
import { User } from '../../users/entities/user.entity';

export enum QuoteStatus {
  DRAFT = 'draft',
  SENT = 'sent',
  VIEWED = 'viewed',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

export interface QuoteMetadata {
  notes?: string;
  terms?: string;
  paymentMethod?: string;
  deliveryTerms?: string;
  customFields?: Record<string, unknown>;
  [key: string]: unknown;
}

@Entity('quotes')
@Index('idx_quotes_tenant_id', ['tenantId'])
@Index('idx_quotes_prospect_id', ['prospectId'])
@Index('idx_quotes_status', ['status'])
@Index('idx_quotes_created_by_id', ['createdById'])
export class Quote {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  @Index('idx_quotes_tenant_id_fk')
  tenantId!: string;

  @Column({ name: 'prospect_id', type: 'uuid' })
  @Index('idx_quotes_prospect_id_fk')
  prospectId!: string;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  @Index('idx_quotes_created_by_id_fk')
  createdById!: string | null;

  @Column({ name: 'quote_number', type: 'varchar', length: 50 })
  @Index('idx_quotes_quote_number')
  quoteNumber!: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: QuoteStatus,
    default: QuoteStatus.DRAFT,
  })
  status!: QuoteStatus;

  @Column({ name: 'title', type: 'varchar', length: 500 })
  title!: string;

  @Column({
    name: 'subtotal',
    type: 'decimal',
    precision: 15,
    scale: 2,
    default: 0,
  })
  subtotal!: number;

  @Column({
    name: 'discount_amount',
    type: 'decimal',
    precision: 15,
    scale: 2,
    default: 0,
  })
  discountAmount!: number;

  @Column({
    name: 'discount_percent',
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 0,
  })
  discountPercent!: number;

  @Column({
    name: 'tax_amount',
    type: 'decimal',
    precision: 15,
    scale: 2,
    default: 0,
  })
  taxAmount!: number;

  @Column({
    name: 'total_amount',
    type: 'decimal',
    precision: 15,
    scale: 2,
    default: 0,
  })
  totalAmount!: number;

  @Column({ name: 'currency', type: 'varchar', length: 3, default: 'USD' })
  currency!: string;

  @Column({ name: 'valid_until', type: 'date', nullable: true })
  validUntil!: Date | null;

  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sentAt!: Date | null;

  @Column({ name: 'viewed_at', type: 'timestamptz', nullable: true })
  viewedAt!: Date | null;

  @Column({ name: 'accepted_at', type: 'timestamptz', nullable: true })
  acceptedAt!: Date | null;

  @Column({ name: 'rejected_at', type: 'timestamptz', nullable: true })
  rejectedAt!: Date | null;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason!: string | null;

  @Column({
    name: 'public_token',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  @Index('idx_quotes_public_token', { unique: true })
  publicToken!: string | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: QuoteMetadata;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;

  @ManyToOne(() => Prospect, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'prospect_id' })
  prospect!: Prospect;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy!: User | null;

  @OneToMany('QuoteLineItem', 'quote')
  lineItems!: unknown[];
}
