import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export enum DashboardPeriod {
  TODAY = 'today',
  LAST_7D = '7d',
  LAST_30D = '30d',
  LAST_90D = '90d',
  LAST_1Y = '1y',
  CUSTOM = 'custom',
}

export enum ExportFormat {
  JSON = 'json',
  CSV = 'csv',
  PDF = 'pdf',
}

export class DashboardQueryDto {
  @ApiPropertyOptional({
    enum: DashboardPeriod,
    default: DashboardPeriod.LAST_30D,
  })
  @IsOptional()
  @IsEnum(DashboardPeriod)
  period?: DashboardPeriod;

  @ApiPropertyOptional({
    description: 'Custom range start (ISO 8601) — required when period=custom',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    description: 'Custom range end (ISO 8601) — required when period=custom',
  })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ description: 'Filter by organizer / user ID' })
  @IsOptional()
  @IsUUID()
  userId?: string;
}

export class ExportQueryDto extends DashboardQueryDto {
  @ApiPropertyOptional({ enum: ExportFormat, default: ExportFormat.CSV })
  @IsOptional()
  @IsEnum(ExportFormat)
  format?: ExportFormat;

  @ApiPropertyOptional({
    description: 'Comma-separated list of metric names to export',
  })
  @IsOptional()
  @IsString()
  metrics?: string;
}

export class TrackEventDto {
  @ApiPropertyOptional({
    description: 'User ID triggering the event (null for anonymous)',
  })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resourceType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  resourceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  properties?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sessionId?: string;
}
