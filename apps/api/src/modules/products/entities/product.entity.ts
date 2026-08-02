import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Category } from './category.entity';

export enum ProductType {
  PRODUCT = 'product',
  SERVICE = 'service',
}

export enum PricingModel {
  FIXED = 'fixed',
  PER_UNIT = 'per_unit',
  TIERED = 'tiered',
  RECURRING = 'recurring',
}

export interface ProductTier {
  upTo?: number;
  price?: number;
}

export interface ProductMetadata {
  sku?: string;
  barcode?: string;
  weight?: number;
  dimensions?: { width: number; height: number; depth: number };
  tags?: string[];
  attributes?: Record<string, unknown>;
  [key: string]: unknown;
}

@Entity('products')
@Index('idx_products_tenant_status', ['tenantId', 'isActive'])
@Index('idx_products_category_id', ['categoryId'])
@Index('idx_products_type', ['type'])
export class Product extends BaseEntity {
  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  @Index('idx_products_category_id_fk')
  categoryId!: string | null;

  @Column({ name: 'name', type: 'varchar', length: 500 })
  name!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({
    name: 'short_description',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  shortDescription!: string | null;

  @Column({
    name: 'type',
    type: 'enum',
    enum: ProductType,
    default: ProductType.PRODUCT,
  })
  type!: ProductType;

  @Column({
    name: 'pricing_model',
    type: 'enum',
    enum: PricingModel,
    default: PricingModel.FIXED,
  })
  pricingModel!: PricingModel;

  @Column({ name: 'unit_price', type: 'decimal', precision: 15, scale: 2 })
  unitPrice!: number;

  @Column({ name: 'currency', type: 'varchar', length: 3, default: 'USD' })
  currency!: string;

  @Column({
    name: 'tax_rate',
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 0,
  })
  taxRate!: number;

  @Column({
    name: 'unit_of_measure',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  unitOfMeasure!: string | null;

  @Column({ name: 'image_url', type: 'text', nullable: true })
  imageUrl!: string | null;

  @Column({ name: 'tiers', type: 'jsonb', nullable: true })
  tiers!: ProductTier[] | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: ProductMetadata;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder!: number;

  @ManyToOne(() => Category, (category) => category.products, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'category_id' })
  category!: Category | null;
}
