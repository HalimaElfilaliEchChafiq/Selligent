import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Tenant } from '../../tenants/entities/tenant.entity';
import { Subscription } from './subscription.entity';

export enum InvoiceStatus {
  DRAFT = 'draft',
  OPEN = 'open',
  PAID = 'paid',
  VOID = 'void',
  UNCOLLECTIBLE = 'uncollectible',
}

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitAmount: number;
  total: number;
}

@Entity('invoices')
@Index('idx_invoices_tenant_id', ['tenantId'])
@Index('idx_invoices_subscription_id', ['subscriptionId'])
@Index('idx_invoices_status', ['status'])
@Index('idx_invoices_due_date', ['dueDate'])
export class Invoice extends BaseEntity {
  @Column({ name: 'subscription_id', type: 'uuid', nullable: true })
  @Index('idx_invoices_subscription_id_fk')
  subscriptionId!: string | null;

  @Column({ name: 'invoice_number', type: 'varchar', length: 50 })
  @Index('idx_invoices_invoice_number')
  invoiceNumber!: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: InvoiceStatus,
    default: InvoiceStatus.DRAFT,
  })
  status!: InvoiceStatus;

  @Column({ name: 'amount_due', type: 'decimal', precision: 15, scale: 2 })
  amountDue!: number;

  @Column({
    name: 'amount_paid',
    type: 'decimal',
    precision: 15,
    scale: 2,
    default: 0,
  })
  amountPaid!: number;

  @Column({ name: 'currency', type: 'varchar', length: 3, default: 'USD' })
  currency!: string;

  @Column({ name: 'period_start', type: 'timestamptz', nullable: true })
  periodStart!: Date | null;

  @Column({ name: 'period_end', type: 'timestamptz', nullable: true })
  periodEnd!: Date | null;

  @Column({ name: 'due_date', type: 'timestamptz', nullable: true })
  dueDate!: Date | null;

  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt!: Date | null;

  @Column({ name: 'pdf_url', type: 'text', nullable: true })
  pdfUrl!: string | null;

  @Column({
    name: 'stripe_invoice_id',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  @Index('idx_invoices_stripe_id')
  stripeInvoiceId!: string | null;

  @Column({ name: 'line_items', type: 'jsonb', default: [] })
  lineItems!: InvoiceLineItem[];

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @ManyToOne(() => Tenant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenant_id' })
  tenant!: Tenant;

  @ManyToOne(() => Subscription, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'subscription_id' })
  subscription!: Subscription | null;
}
