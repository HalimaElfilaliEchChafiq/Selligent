/**
 * Product catalog types shared between backend and frontend.
 */

/** Product classification */
export enum ProductType {
  PRODUCT = 'PRODUCT',
  SERVICE = 'SERVICE',
}

/** Pricing model for a product */
export enum PricingModel {
  FIXED = 'FIXED',
  PER_UNIT = 'PER_UNIT',
  TIERED = 'TIERED',
  RECURRING = 'RECURRING',
}

/** Tiered pricing bracket */
export interface PricingTier {
  minQty: number;
  maxQty?: number;
  unitPrice: number;
}

/** Product entity */
export interface Product {
  id: string;
  tenantId: string;
  name: string;
  description?: string;
  sku?: string;
  type: ProductType;
  pricingModel: PricingModel;
  basePrice: number;
  currency: string;
  unit?: string;
  tiers?: PricingTier[];
  taxRate?: number;
  imageUrl?: string;
  isActive: boolean;
  metadata?: Record<string, unknown>;
  createdAt: Date | string;
  updatedAt: Date | string;
}

/** Create product request */
export interface CreateProductRequest {
  name: string;
  description?: string;
  sku?: string;
  type: ProductType;
  pricingModel: PricingModel;
  basePrice: number;
  currency: string;
  unit?: string;
  tiers?: PricingTier[];
  taxRate?: number;
  imageUrl?: string;
}

/** Update product request */
export type UpdateProductRequest = Partial<CreateProductRequest>;
