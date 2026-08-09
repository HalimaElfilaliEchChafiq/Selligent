import {
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  IsBoolean,
  IsArray,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { PricingModel, ProductType } from '../entities/product.entity';

export class ProductTierDto {
  @ApiPropertyOptional({
    description: 'Max units for this tier (null = unlimited)',
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  upTo?: number;

  @ApiProperty({ description: 'Price per unit for this tier' })
  @IsNumber()
  @Min(0)
  price!: number;
}

export class CreateProductDto {
  @ApiProperty({ description: 'Product name', example: 'Starter Plan' })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  name!: string;

  @ApiPropertyOptional({ description: 'Full product description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    description: 'Short marketing description (max 500 chars)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  shortDescription?: string;

  @ApiPropertyOptional({
    description: 'Category ID (must belong to same tenant)',
  })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ enum: ProductType, default: ProductType.PRODUCT })
  @IsOptional()
  @IsEnum(ProductType)
  type?: ProductType;

  @ApiPropertyOptional({ enum: PricingModel, default: PricingModel.FIXED })
  @IsOptional()
  @IsEnum(PricingModel)
  pricingModel?: PricingModel;

  @ApiProperty({ description: 'Base unit price', example: 49.99 })
  @IsNumber()
  @Min(0)
  unitPrice!: number;

  @ApiPropertyOptional({
    description: 'ISO 4217 currency code',
    default: 'USD',
  })
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiPropertyOptional({ description: 'Tax rate %', example: 20 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  taxRate?: number;

  @ApiPropertyOptional({
    description: 'Unit of measure (e.g., seat, month, GB)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  unitOfMeasure?: string;

  @ApiPropertyOptional({
    description: 'Price tiers (for tiered pricing model)',
    type: [ProductTierDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductTierDto)
  tiers?: ProductTierDto[];

  @ApiPropertyOptional({ description: 'S3 image URL (set by upload endpoint)' })
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional({
    description:
      'Additional metadata (sku, barcode, dimensions, tags, attributes)',
    example: { sku: 'SKU-001', tags: ['saas', 'software'] },
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  @ApiPropertyOptional({
    description: 'Display order within category',
    default: 0,
  })
  @IsOptional()
  @IsNumber()
  sortOrder?: number;

  @ApiPropertyOptional({
    description: 'Whether product is visible/purchasable',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
