import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { AppointmentType } from '../entities/appointment.entity';

export class CreateAppointmentDto {
  @ApiProperty({
    description: 'Title of the appointment',
    example: 'Product Demo – Acme Corp',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title!: string;

  @ApiPropertyOptional({
    description: 'Prospect ID (optional – internal meetings have no prospect)',
  })
  @IsOptional()
  @IsUUID()
  prospectId?: string;

  @ApiProperty({ description: 'Organizer (assigned user) ID' })
  @IsUUID()
  organizerId!: string;

  @ApiPropertyOptional({
    enum: AppointmentType,
    default: AppointmentType.MEETING,
  })
  @IsOptional()
  @IsEnum(AppointmentType)
  type?: AppointmentType;

  @ApiProperty({
    description: 'Start time (ISO 8601 UTC)',
    example: '2026-09-15T10:00:00Z',
  })
  @IsDateString()
  startTime!: string;

  @ApiProperty({
    description: 'End time (ISO 8601 UTC)',
    example: '2026-09-15T11:00:00Z',
  })
  @IsDateString()
  endTime!: string;

  @ApiPropertyOptional({
    description: 'IANA timezone name (for display only; stored UTC)',
    default: 'UTC',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  timezone?: string;

  @ApiPropertyOptional({ description: 'Physical or virtual location' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  location?: string;

  @ApiPropertyOptional({ description: 'Video meeting URL (Zoom, Meet, Teams)' })
  @IsOptional()
  @IsString()
  meetingUrl?: string;

  @ApiPropertyOptional({ description: 'Additional notes or agenda' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Extra metadata' })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
