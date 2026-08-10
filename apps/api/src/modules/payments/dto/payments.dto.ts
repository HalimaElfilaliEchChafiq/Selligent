import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { BillingInterval } from '../entities/subscription.entity';

export class ChangePlanDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440001',
    description: 'UUID of the new plan to switch to',
  })
  @IsString()
  planId!: string;

  @ApiProperty({
    enum: BillingInterval,
    example: BillingInterval.MONTHLY,
    description: 'New billing interval',
  })
  @IsEnum(BillingInterval)
  interval!: BillingInterval;
}

export class ApplyCouponDto {
  @ApiProperty({
    example: 'SUMMER25',
    description: 'Stripe promotion code to apply to the active subscription',
  })
  @IsString()
  code!: string;
}

export class BillingPortalDto {
  @ApiPropertyOptional({
    example: 'https://app.selligent.io/billing',
    description: 'URL to return to after leaving the billing portal',
  })
  @IsOptional()
  @IsString()
  returnUrl?: string;
}
