import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

export enum DiscountType {
  PERCENT = 'percent',
  FIXED = 'fixed',
}

export enum CouponStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  EXPIRED = 'expired',
}

/**
 * Coupon entity — discount codes applicable to subscriptions.
 * Scoped to a tenant for per-tenant promotional codes.
 */
@Entity('coupons')
@Index('idx_coupons_tenant_id', ['tenantId'])
@Index('idx_coupons_code', ['code'])
export class Coupon extends BaseEntity {
  @Column({ name: 'code', type: 'varchar', length: 100 })
  @Index('idx_coupons_code_unique', { unique: true })
  code!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({
    name: 'discount_type',
    type: 'enum',
    enum: DiscountType,
    default: DiscountType.PERCENT,
  })
  discountType!: DiscountType;

  @Column({ name: 'discount_value', type: 'decimal', precision: 15, scale: 2 })
  discountValue!: number;

  @Column({
    name: 'status',
    type: 'enum',
    enum: CouponStatus,
    default: CouponStatus.ACTIVE,
  })
  status!: CouponStatus;

  @Column({ name: 'max_redemptions', type: 'integer', nullable: true })
  maxRedemptions!: number | null;

  @Column({ name: 'times_redeemed', type: 'integer', default: 0 })
  timesRedeemed!: number;

  @Column({ name: 'valid_from', type: 'timestamptz', nullable: true })
  validFrom!: Date | null;

  @Column({ name: 'valid_until', type: 'timestamptz', nullable: true })
  validUntil!: Date | null;

  @Column({ name: 'applicable_plan_ids', type: 'jsonb', default: [] })
  applicablePlanIds!: string[];

  @Column({
    name: 'stripe_coupon_id',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  stripeCouponId!: string | null;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;
}
