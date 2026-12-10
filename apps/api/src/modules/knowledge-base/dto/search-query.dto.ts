import {
  IsString,
  MinLength,
  IsOptional,
  IsInt,
  Min,
  Max,
  IsNumber,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SearchQueryDto {
  @ApiProperty({
    description: 'Natural language search query',
    example: 'How do I set up a new sales pipeline?',
    minLength: 3,
  })
  @IsString()
  @MinLength(3)
  query!: string;

  @ApiPropertyOptional({
    description: 'Number of top results to return',
    default: 5,
    minimum: 1,
    maximum: 20,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  @Type(() => Number)
  topK?: number = 5;

  @ApiPropertyOptional({
    description:
      'Minimum similarity score threshold (0–1). Lower = more results, less relevant. Defaults to RAG_SIMILARITY_THRESHOLD (0.65).',
    minimum: 0,
    maximum: 1,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  @Type(() => Number)
  threshold?: number;
}
