import { IsDateString, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../../common/dto/pagination.dto';
import { ActivityType } from '../entities/activity.entity';

export class ListActivitiesQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    enum: ActivityType,
    description: 'Filter by activity type',
  })
  @IsOptional()
  @IsEnum(ActivityType)
  type?: ActivityType;

  @ApiPropertyOptional({ description: 'Filter by prospect ID' })
  @IsOptional()
  @IsUUID()
  prospectId?: string;

  @ApiPropertyOptional({ description: 'Filter by opportunity ID' })
  @IsOptional()
  @IsUUID()
  opportunityId?: string;

  @ApiPropertyOptional({ description: 'Filter by user ID (creator)' })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({
    description: 'Filter activities from this date (ISO timestamp)',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    description: 'Filter activities until this date (ISO timestamp)',
  })
  @IsOptional()
  @IsDateString()
  to?: string;
}
