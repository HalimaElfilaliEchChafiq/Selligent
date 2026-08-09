import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ActivityOutcome, ActivityType } from '../entities/activity.entity';

export class CreateActivityDto {
  @ApiProperty({
    description: 'Title of the activity',
    example: 'Discovery call',
  })
  @IsString()
  @MaxLength(500)
  title!: string;

  @ApiProperty({ enum: ActivityType, description: 'Type of activity' })
  @IsEnum(ActivityType)
  type!: ActivityType;

  @ApiProperty({ description: 'When the activity occurred (ISO timestamp)' })
  @IsDateString()
  occurredAt!: string;

  @ApiPropertyOptional({ description: 'ID of the associated prospect' })
  @IsOptional()
  @IsUUID()
  prospectId?: string;

  @ApiPropertyOptional({ description: 'ID of the associated opportunity' })
  @IsOptional()
  @IsUUID()
  opportunityId?: string;

  @ApiPropertyOptional({ description: 'Detailed description or notes' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    enum: ActivityOutcome,
    description: 'Outcome of the activity',
  })
  @IsOptional()
  @IsEnum(ActivityOutcome)
  outcome?: ActivityOutcome;

  @ApiPropertyOptional({
    description: 'Duration in minutes',
    example: 30,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  durationMinutes?: number;

  @ApiPropertyOptional({
    description: 'Additional metadata',
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
