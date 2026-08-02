import {
  Entity,
  Column,
  Index,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum PlanTier {
  STARTER = 'starter',
  PROFESSIONAL = 'professional',
  BUSINESS = 'business',
  ENTERPRISE = 'enterprise',
}

export enum PlanStatus {
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  HIDDEN = 'hidden',
}

export enum PlanBillingInterval {
  MONTHLY = 'monthly',
  YEARLY = 'yearly',
}

export interface PlanLimits {
  maxUsers?: number;
  maxProspects?: number;
  maxConversationsPerMonth?: number;
  maxDocuments?: number;
  maxDocumentSizeMb?: number;
  maxApiCallsPerMonth?: number;
  maxEmailsPerMonth?: number;
  maxSmsPerMonth?: number;
  dataRetentionDays?: number;
}

export interface PlanFeatures {
  aiSalesAgent?: boolean;
  knowledgeBase?: boolean;
  voiceAi?: boolean;
  whatsappAi?: boolean;
  emailAi?: boolean;
  crmSync?: boolean;
  advancedAnalytics?: boolean;
  customBranding?: boolean;
  apiAccess?: boolean;
  webhooks?: boolean;
  ssoSaml?: boolean;
  prioritySupport?: boolean;
  dedicatedAccountManager?: boolean;
}

/**
 * Plan entity — SaaS subscription plan definitions (global, not tenant-scoped).
 * Defined by SaaS admins; referenced by tenants via plan_id.
 */
@Entity('plans')
@Index('idx_plans_tier', ['tier'])
@Index('idx_plans_status', ['status'])
export class Plan {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'name', type: 'varchar', length: 100 })
  name!: string;

  @Column({ name: 'slug', type: 'varchar', length: 50, unique: true })
  @Index('idx_plans_slug', { unique: true })
  slug!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  @Column({
    name: 'tier',
    type: 'enum',
    enum: PlanTier,
  })
  tier!: PlanTier;

  @Column({
    name: 'status',
    type: 'enum',
    enum: PlanStatus,
    default: PlanStatus.ACTIVE,
  })
  status!: PlanStatus;

  @Column({
    name: 'price_monthly',
    type: 'decimal',
    precision: 15,
    scale: 2,
    default: 0,
  })
  priceMonthly!: number;

  @Column({
    name: 'price_yearly',
    type: 'decimal',
    precision: 15,
    scale: 2,
    default: 0,
  })
  priceYearly!: number;

  @Column({ name: 'currency', type: 'varchar', length: 3, default: 'USD' })
  currency!: string;

  @Column({
    name: 'stripe_price_id_monthly',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  stripePriceIdMonthly!: string | null;

  @Column({
    name: 'stripe_price_id_yearly',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  stripePriceIdYearly!: string | null;

  @Column({ name: 'limits', type: 'jsonb', default: {} })
  limits!: PlanLimits;

  @Column({ name: 'features', type: 'jsonb', default: {} })
  features!: PlanFeatures;

  @Column({ name: 'is_publicly_visible', type: 'boolean', default: true })
  isPubliclyVisible!: boolean;

  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder!: number;

  @Column({ name: 'trial_days', type: 'integer', default: 14 })
  trialDays!: number;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
