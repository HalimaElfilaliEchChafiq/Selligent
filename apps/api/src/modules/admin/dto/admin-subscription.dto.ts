import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BillingInterval } from '../../payments/entities/subscription.entity';

export class OverridePlanDto {
  @ApiProperty({
    description: 'Plan UUID to assign directly (bypasses Stripe)',
  })
  @IsString()
  @IsNotEmpty()
  planId!: string;

  @ApiProperty({ enum: BillingInterval })
  @IsEnum(BillingInterval)
  billingInterval!: BillingInterval;

  @ApiProperty({ example: 'Partnership agreement — free Professional plan' })
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class ApplyCreditDto {
  @ApiProperty({
    example: 50,
    description: 'Credit amount (positive = credit, negative = debit)',
  })
  @IsNumber()
  amount!: number;

  @ApiProperty({ example: 'USD' })
  @IsString()
  currency!: string;

  @ApiProperty({
    example: 'Courtesy credit for service disruption on 2026-08-01',
  })
  @IsString()
  @IsNotEmpty()
  reason!: string;

  @ApiPropertyOptional({
    example: '2027-01-01T00:00:00Z',
    description: 'Credit expiry date',
  })
  @IsOptional()
  @IsString()
  expiresAt?: string;
}

export class ImpersonateDto {
  @ApiProperty({ description: 'UUID of the user to impersonate' })
  @IsString()
  @IsNotEmpty()
  targetUserId!: string;

  @ApiProperty({
    example: 'Investigating reported bug with conversation export',
  })
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class AdminSupportFilterDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  page?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  pageSize?: number;

  @ApiPropertyOptional({ example: '2026-08-01' })
  @IsOptional()
  @IsString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-08-10' })
  @IsOptional()
  @IsString()
  to?: string;

  @ApiPropertyOptional({ example: 'auth.login.failed' })
  @IsOptional()
  @IsString()
  action?: string;
}
