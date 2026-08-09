import { PartialType } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CreateAppointmentDto } from './create-appointment.dto';

export class UpdateAppointmentDto extends PartialType(CreateAppointmentDto) {}

export class RescheduleAppointmentDto {
  @ApiPropertyOptional({ description: 'New start time (ISO 8601 UTC)' })
  @IsString()
  startTime!: string;

  @ApiPropertyOptional({ description: 'New end time (ISO 8601 UTC)' })
  @IsString()
  endTime!: string;

  @ApiPropertyOptional({ description: 'Reason for rescheduling' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class CancelAppointmentDto {
  @ApiPropertyOptional({ description: 'Reason for cancellation' })
  @IsOptional()
  @IsString()
  reason?: string;
}
