import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Product } from './product.entity';

@Entity('product_promotions')
@Index('idx_product_promotions_tenant_id', ['tenantId'])
@Index('idx_product_promotions_product_id', ['productId'])
@Index('idx_product_promotions_code', ['code'])
@Index('idx_product_promotions_active', ['tenantId', 'isActive'])
export class ProductPromotion extends BaseEntity {
  @Column({ name: 'product_id', type: 'uuid' })
  @Index('idx_product_promotions_product_id_fk')
  productId!: string;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  /**
   * Discount percentage (0-100). Mutually exclusive with discountAmount.
   * If both are set, discountPercent takes precedence.
   */
  @Column({
    name: 'discount_percent',
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  discountPercent!: number | null;

  /**
   * Fixed discount amount in the product's currency.
   * Used when discountPercent is null.
   */
  @Column({
    name: 'discount_amount',
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
  })
  discountAmount!: number | null;

  /** Optional promo code for customer-activated discounts. */
  @Column({ name: 'code', type: 'varchar', length: 50, nullable: true })
  code!: string | null;

  @Column({ name: 'starts_at', type: 'timestamptz', nullable: true })
  startsAt!: Date | null;

  @Column({ name: 'ends_at', type: 'timestamptz', nullable: true })
  endsAt!: Date | null;

  /** Maximum total uses across all customers (null = unlimited). */
  @Column({ name: 'usage_limit', type: 'integer', nullable: true })
  usageLimit!: number | null;

  /** Counter incremented on every application of this promotion. */
  @Column({ name: 'usage_count', type: 'integer', default: 0 })
  usageCount!: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  // ─── Relations ──────────────────────────────────────────────────────────────

  @ManyToOne(() => Product, (product) => product.promotions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'product_id' })
  product!: Product;
}
