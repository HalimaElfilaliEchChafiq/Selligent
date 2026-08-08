/**
 * ListProspectsQueryDto — query parameters for GET /api/v1/prospects.
 *
 * Extends PaginationDto with prospect-specific filters:
 *  - search:       ILIKE match across name, email, company
 *  - status:       ProspectStatus enum filter
 *  - source:       ProspectSource enum filter
 *  - assignedToId: UUID filter for assigned commercial user
 *  - aiScoreMin/Max: numeric range filter on AI score
 */
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { PaginationDto } from '../../../common/dto/pagination.dto';
import { ProspectSource, ProspectStatus } from '../entities/prospect.entity';

export class ListProspectsQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    description:
      'Full-text search against name, email, and company (case-insensitive)',
    example: 'karim',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  search?: string;

  @ApiPropertyOptional({
    enum: ProspectStatus,
    description: 'Filter by prospect status',
    example: ProspectStatus.NEW,
  })
  @IsOptional()
  @IsEnum(ProspectStatus, { message: 'status must be a valid ProspectStatus' })
  status?: ProspectStatus;

  @ApiPropertyOptional({
    enum: ProspectSource,
    description: 'Filter by lead source',
    example: ProspectSource.WIDGET,
  })
  @IsOptional()
  @IsEnum(ProspectSource, { message: 'source must be a valid ProspectSource' })
  source?: ProspectSource;

  @ApiPropertyOptional({ description: 'Filter by assigned user UUID' })
  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @ApiPropertyOptional({
    description: 'Minimum AI score (inclusive)',
    example: 50,
    minimum: 0,
    maximum: 110,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(110)
  aiScoreMin?: number;

  @ApiPropertyOptional({
    description: 'Maximum AI score (inclusive)',
    example: 100,
    minimum: 0,
    maximum: 110,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(110)
  aiScoreMax?: number;
}
