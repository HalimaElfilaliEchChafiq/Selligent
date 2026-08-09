import {
  IsDateString,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateOpportunityDto {
  @ApiProperty({
    description: 'Title of the opportunity',
    example: 'Enterprise deal with Acme Corp',
  })
  @IsString()
  @MaxLength(500)
  title!: string;

  @ApiProperty({ description: 'ID of the associated prospect' })
  @IsUUID()
  prospectId!: string;

  @ApiProperty({ description: 'ID of the initial pipeline stage' })
  @IsUUID()
  stageId!: string;

  @ApiPropertyOptional({ description: 'Estimated value of the opportunity' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  value?: number;

  @ApiPropertyOptional({ description: 'Currency code', default: 'USD' })
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiPropertyOptional({
    description: 'Probability of winning (0-100)',
    example: 75.5,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  probability?: number;

  @ApiPropertyOptional({ description: 'Expected close date (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  closeDate?: string;

  @ApiPropertyOptional({ description: 'Detailed description or notes' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'ID of the assigned commercial user' })
  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @ApiPropertyOptional({
    description: 'Additional metadata',
    example: { source: 'partner_referral' },
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
