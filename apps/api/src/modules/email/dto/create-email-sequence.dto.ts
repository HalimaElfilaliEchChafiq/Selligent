import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { EmailSequenceTrigger } from '../entities/email-sequence.entity';

export class SequenceStepDto {
  @ApiProperty({ description: 'Step order (0-indexed)' })
  @IsInt()
  @Min(0)
  order!: number;

  @ApiProperty({ description: 'Email template ID for this step' })
  @IsUUID()
  templateId!: string;

  @ApiPropertyOptional({
    description: 'Delay in days before sending this step',
    default: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  delayDays?: number;

  @ApiPropertyOptional({
    description: 'Delay in hours before sending this step',
    default: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  delayHours?: number;

  @ApiPropertyOptional({
    description: 'Override subject line for this step',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  subject?: string;

  @ApiPropertyOptional({
    description: 'Condition expression for conditional sending',
  })
  @IsOptional()
  @IsString()
  condition?: string;
}

export class CreateEmailSequenceDto {
  @ApiProperty({ description: 'Sequence name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({ description: 'Sequence description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    enum: EmailSequenceTrigger,
    default: EmailSequenceTrigger.MANUAL,
  })
  @IsOptional()
  @IsEnum(EmailSequenceTrigger)
  trigger?: EmailSequenceTrigger;

  @ApiProperty({
    type: [SequenceStepDto],
    description: 'Ordered email steps with delays',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SequenceStepDto)
  steps!: SequenceStepDto[];

  @ApiPropertyOptional({
    type: [String],
    description: 'Conditions that cause a prospect to exit the sequence',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  exitConditions?: string[];
}
