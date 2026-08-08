/**
 * UpdateProspectDto — validated payload for PATCH /api/v1/prospects/:id.
 *
 * All fields optional — only supplied fields are updated.
 * Allows status transitions and BANT flag updates.
 */
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { ProspectSource, ProspectStatus } from '../entities/prospect.entity';

export class UpdateProspectDto {
  @ApiPropertyOptional({ description: 'Full name', example: 'Karim El Amrani' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({
    description: 'Email address',
    example: 'karim@example.com',
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({
    description: 'Phone number',
    example: '+212600000000',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ description: 'Company name', example: 'Acme Corp' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  company?: string;

  @ApiPropertyOptional({ description: 'Country', example: 'Morocco' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @ApiPropertyOptional({ description: 'City', example: 'Casablanca' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({
    enum: ProspectSource,
    description: 'Lead source channel',
  })
  @IsOptional()
  @IsEnum(ProspectSource)
  source?: ProspectSource;

  @ApiPropertyOptional({ enum: ProspectStatus, description: 'Prospect status' })
  @IsOptional()
  @IsEnum(ProspectStatus)
  status?: ProspectStatus;

  @ApiPropertyOptional({ description: 'Job title', example: 'CTO' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  jobTitle?: string;

  @ApiPropertyOptional({ description: 'Industry', example: 'Technology' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  industry?: string;

  @ApiPropertyOptional({ description: 'Company size range', example: '51-200' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  companySize?: string;

  @ApiPropertyOptional({
    description: 'Annual revenue in USD',
    example: 1000000,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  annualRevenue?: number;

  @ApiPropertyOptional({ description: 'LinkedIn profile URL' })
  @IsOptional()
  @IsUrl()
  linkedinUrl?: string;

  @ApiPropertyOptional({ description: 'Company website URL' })
  @IsOptional()
  @IsUrl()
  website?: string;

  @ApiPropertyOptional({
    description: 'Detected or overridden language',
    example: 'fr',
  })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;

  // ── BANT scoring inputs ──────────────────────────────────────────────────

  @ApiPropertyOptional({ description: 'BANT: Budget confirmed' })
  @IsOptional()
  @IsBoolean()
  budgetConfirmed?: boolean;

  @ApiPropertyOptional({ description: 'BANT: Is a decision maker' })
  @IsOptional()
  @IsBoolean()
  isDecisionMaker?: boolean;

  @ApiPropertyOptional({
    description: 'BANT: Has expressed a pain point / need',
  })
  @IsOptional()
  @IsBoolean()
  hasExpressedNeed?: boolean;

  @ApiPropertyOptional({ description: 'BANT: Timeline within 3 months' })
  @IsOptional()
  @IsBoolean()
  timelineWithin3Months?: boolean;

  // ── Extra metadata ────────────────────────────────────────────────────────

  @ApiPropertyOptional({
    description: 'Additional metadata (merged with existing)',
    example: { tags: ['enterprise', 'priority'] },
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
