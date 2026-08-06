/**
 * DTO for updating a tenant's basic profile information.
 * All fields are optional — only supplied fields are updated.
 */
import {
  IsString,
  IsOptional,
  IsUrl,
  MaxLength,
  Matches,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateTenantDto {
  @ApiPropertyOptional({
    example: 'Acme Corporation',
    description: 'Display name of the company',
    maxLength: 255,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({
    example: 'app.acme.com',
    description: 'Custom domain for white-label access (without protocol)',
    maxLength: 255,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  domain?: string;

  @ApiPropertyOptional({
    example: 'https://cdn.acme.com/logo.png',
    description: 'URL of the company logo',
  })
  @IsOptional()
  @IsUrl({}, { message: 'logoUrl must be a valid URL' })
  logoUrl?: string;

  @ApiPropertyOptional({
    example: 'Europe/Paris',
    description: 'IANA timezone identifier',
    maxLength: 50,
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  timezone?: string;

  @ApiPropertyOptional({
    example: 'fr',
    description: 'BCP-47 language tag for the default UI language',
    maxLength: 10,
  })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  @Matches(/^[a-z]{2}(-[A-Z]{2})?$/, {
    message: 'defaultLanguage must be a valid BCP-47 tag (e.g. en, fr, pt-BR)',
  })
  defaultLanguage?: string;

  @ApiPropertyOptional({
    example: 'EUR',
    description: 'ISO 4217 currency code',
    maxLength: 3,
  })
  @IsOptional()
  @IsString()
  @MaxLength(3)
  @Matches(/^[A-Z]{3}$/, {
    message: 'defaultCurrency must be an ISO 4217 code (e.g. USD, EUR)',
  })
  defaultCurrency?: string;
}
