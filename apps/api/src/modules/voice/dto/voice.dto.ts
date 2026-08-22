import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

// ─── Initiate Call ────────────────────────────────────────────────────────────

export class InitiateCallDto {
  @ApiProperty({
    description: 'Target phone number (E.164 format)',
    example: '+1234567890',
  })
  @IsString()
  @IsNotEmpty()
  to!: string;

  @ApiPropertyOptional({
    description:
      'Caller ID phone number (E.164). Uses tenant default if omitted.',
  })
  @IsOptional()
  @IsString()
  from?: string;

  @ApiPropertyOptional({
    description: 'Whether to record the call',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  record?: boolean;

  @ApiPropertyOptional({
    description: 'Max call duration in seconds',
    default: 3600,
  })
  @IsOptional()
  @IsNumber()
  @Min(30)
  @Max(7200)
  timeout?: number;

  @ApiPropertyOptional({ description: 'Associated prospect ID' })
  @IsOptional()
  @IsUUID()
  prospectId?: string;

  @ApiPropertyOptional({
    description: 'System prompt for the voice AI agent during this call',
  })
  @IsOptional()
  @IsString()
  systemPrompt?: string;

  @ApiPropertyOptional({
    description: 'TTS voice ID to use for this call',
  })
  @IsOptional()
  @IsString()
  voice?: string;

  @ApiPropertyOptional({
    description: 'STT language code (BCP-47)',
    default: 'en-US',
  })
  @IsOptional()
  @IsString()
  language?: string;
}

// ─── Call Status Query ────────────────────────────────────────────────────────

export enum CallStatusFilter {
  ALL = 'all',
  ACTIVE = 'active',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export class ListCallsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsNumber()
  limit?: number;

  @ApiPropertyOptional({
    enum: CallStatusFilter,
    default: CallStatusFilter.ALL,
  })
  @IsOptional()
  @IsEnum(CallStatusFilter)
  status?: CallStatusFilter;

  @ApiPropertyOptional({ description: 'Filter by prospect ID' })
  @IsOptional()
  @IsUUID()
  prospectId?: string;
}

// ─── Voice Config ─────────────────────────────────────────────────────────────

export class UpdateVoiceConfigDto {
  @ApiPropertyOptional({ description: 'Default TTS voice ID' })
  @IsOptional()
  @IsString()
  defaultVoice?: string;

  @ApiPropertyOptional({
    description: 'Default STT language (BCP-47)',
    default: 'en-US',
  })
  @IsOptional()
  @IsString()
  defaultLanguage?: string;

  @ApiPropertyOptional({
    description: 'Default system prompt for voice AI agent',
  })
  @IsOptional()
  @IsString()
  systemPrompt?: string;

  @ApiPropertyOptional({
    description: 'Target end-to-end latency in ms',
    default: 500,
  })
  @IsOptional()
  @IsNumber()
  @Min(100)
  @Max(5000)
  targetLatencyMs?: number;

  @ApiPropertyOptional({
    description: 'Recording retention period in days (0 = no retention limit)',
    default: 90,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(365)
  retentionDays?: number;

  @ApiPropertyOptional({
    description: 'Enable TCPA compliance mode (consent recording required)',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  tcpaCompliance?: boolean;
}
