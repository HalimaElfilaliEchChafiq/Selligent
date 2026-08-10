import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PlanTier,
  PlanBillingInterval,
  PlanLimits,
  PlanFeatures,
} from '../entities/plan.entity';

export class CreatePlanDto {
  @ApiProperty({ example: 'Professional' })
  @IsString()
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: 'professional' })
  @IsString()
  @MaxLength(50)
  slug!: string;

  @ApiPropertyOptional({ example: 'Full-featured plan for growing teams' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: PlanTier })
  @IsEnum(PlanTier)
  tier!: PlanTier;

  @ApiPropertyOptional({ example: 99 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  priceMonthly?: number;

  @ApiPropertyOptional({ example: 990 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  priceYearly?: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiPropertyOptional({ example: 'price_1abc...' })
  @IsOptional()
  @IsString()
  stripePriceIdMonthly?: string;

  @ApiPropertyOptional({ example: 'price_1xyz...' })
  @IsOptional()
  @IsString()
  stripePriceIdYearly?: string;

  @ApiPropertyOptional({ description: 'Plan limits JSONB' })
  @IsOptional()
  @IsObject()
  limits?: PlanLimits;

  @ApiPropertyOptional({ description: 'Plan features JSONB' })
  @IsOptional()
  @IsObject()
  features?: PlanFeatures;

  @ApiPropertyOptional({ example: 14, description: 'Free trial days' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  trialDays?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isPubliclyVisible?: boolean;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}

export class UpdatePlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 99 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  priceMonthly?: number;

  @ApiPropertyOptional({ example: 990 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  priceYearly?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  stripePriceIdMonthly?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  stripePriceIdYearly?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  limits?: PlanLimits;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  features?: PlanFeatures;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  trialDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPubliclyVisible?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}

export class UpdatePlanFeaturesDto {
  @ApiProperty({
    description: 'Partial or full replacement of plan features JSONB',
  })
  @IsObject()
  features!: Partial<PlanFeatures>;
}

export class UpdatePlanLimitsDto {
  @ApiProperty({
    description: 'Partial or full replacement of plan limits JSONB',
  })
  @IsObject()
  limits!: Partial<PlanLimits>;
}
