import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUrl } from 'class-validator';
import { BillingInterval } from '../entities/subscription.entity';

export class CreateCheckoutDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'The UUID of the plan to subscribe to',
  })
  @IsString()
  planId!: string;

  @ApiProperty({
    enum: BillingInterval,
    example: BillingInterval.MONTHLY,
    description: 'Billing cycle — monthly or yearly',
  })
  @IsEnum(BillingInterval)
  interval!: BillingInterval;

  @ApiProperty({
    example: 'https://app.selligent.io/billing/success',
    description: 'URL to redirect to after successful payment',
  })
  @IsUrl()
  successUrl!: string;

  @ApiProperty({
    example: 'https://app.selligent.io/billing',
    description: 'URL to redirect to if the user cancels',
  })
  @IsUrl()
  cancelUrl!: string;

  @ApiPropertyOptional({
    example: 'SUMMER25',
    description: 'Stripe promotion code to apply at checkout',
  })
  @IsOptional()
  @IsString()
  promotionCode?: string;
}
