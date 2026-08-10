import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TenantStatus } from '../../tenants/entities/tenant.entity';

export class CreateAdminTenantDto {
  @ApiProperty({ example: 'Acme Corp', description: 'Company name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({
    example: 'acme-corp',
    description: 'URL slug (auto-generated if omitted)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  slug?: string;

  @ApiPropertyOptional({
    example: 'app.acme.com',
    description: 'Custom domain',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  domain?: string;

  @ApiProperty({
    example: 'admin@acme.com',
    description: 'First admin user email',
  })
  @IsEmail()
  adminEmail!: string;

  @ApiProperty({
    example: 'SecureP@ssw0rd!',
    description: 'First admin user password',
  })
  @IsString()
  @MinLength(8)
  adminPassword!: string;

  @ApiPropertyOptional({ example: 'Jane', description: 'Admin first name' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  adminFirstName?: string;

  @ApiPropertyOptional({ example: 'Smith', description: 'Admin last name' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  adminLastName?: string;

  @ApiPropertyOptional({ description: 'Plan UUID to assign on creation' })
  @IsOptional()
  @IsString()
  planId?: string;

  @ApiPropertyOptional({ example: 'UTC' })
  @IsOptional()
  @IsString()
  timezone?: string;
}

export class UpdateAdminTenantDto {
  @ApiPropertyOptional({ example: 'Acme Corp' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ example: 'app.acme.com' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  domain?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsUrl()
  logoUrl?: string;

  @ApiPropertyOptional({ description: 'Plan UUID' })
  @IsOptional()
  @IsString()
  planId?: string;

  @ApiPropertyOptional({ example: 'Europe/Paris' })
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional({ example: 'fr' })
  @IsOptional()
  @IsString()
  defaultLanguage?: string;

  @ApiPropertyOptional({ example: 'EUR' })
  @IsOptional()
  @IsString()
  @MaxLength(3)
  defaultCurrency?: string;
}

export class SuspendTenantDto {
  @ApiProperty({ example: 'Non-payment — invoice overdue 30 days' })
  @IsString()
  @IsNotEmpty()
  reason!: string;

  @ApiPropertyOptional({
    example: '2026-09-01T00:00:00Z',
    description: 'Auto-reactivate after this date',
  })
  @IsOptional()
  @IsString()
  suspendedUntil?: string;
}

export class AdminTenantFilterDto {
  @ApiPropertyOptional({ enum: TenantStatus })
  @IsOptional()
  @IsEnum(TenantStatus)
  status?: TenantStatus;

  @ApiPropertyOptional({
    example: 'acme',
    description: 'Full-text search on name, slug, domain',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  page?: number;

  @ApiPropertyOptional({ example: 20, default: 20 })
  @IsOptional()
  pageSize?: number;

  @ApiPropertyOptional({ example: 'createdAt', default: 'createdAt' })
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional({ example: 'DESC', default: 'DESC' })
  @IsOptional()
  @IsString()
  sortDir?: 'ASC' | 'DESC';
}
