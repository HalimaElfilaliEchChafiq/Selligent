/**
 * CreateProspectDto — validated payload for POST /api/v1/prospects.
 *
 * Required: name
 * Optional: all other fields including BANT scoring inputs.
 * BANT flags are stored in metadata.bant on the entity.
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
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProspectSource } from '../entities/prospect.entity';

export class CreateProspectDto {
  @ApiProperty({
    description: 'Full name of the prospect',
    example: 'Karim El Amrani',
  })
  @IsString()
  @MaxLength(255)
  name!: string;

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
    default: ProspectSource.MANUAL,
  })
  @IsOptional()
  @IsEnum(ProspectSource)
  source?: ProspectSource;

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

  // ── BANT scoring inputs ──────────────────────────────────────────────────

  @ApiPropertyOptional({
    description: 'BANT: Budget confirmed',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  budgetConfirmed?: boolean;

  @ApiPropertyOptional({
    description: 'BANT: Is a decision maker',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isDecisionMaker?: boolean;

  @ApiPropertyOptional({
    description: 'BANT: Has expressed a pain point / need',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  hasExpressedNeed?: boolean;

  @ApiPropertyOptional({
    description: 'BANT: Timeline within 3 months',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  timelineWithin3Months?: boolean;

  // ── Extra metadata ────────────────────────────────────────────────────────

  @ApiPropertyOptional({
    description: 'Additional metadata (UTM params, tags, custom fields)',
    example: { utmSource: 'google', tags: ['enterprise'] },
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
