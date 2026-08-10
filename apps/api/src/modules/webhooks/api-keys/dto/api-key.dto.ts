import {
  IsArray,
  IsBoolean,
  IsDate,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

// ─── Available API key scopes ─────────────────────────────────────────────────

export const API_KEY_SCOPES = [
  'read:prospects',
  'write:prospects',
  'read:conversations',
  'write:conversations',
  'read:quotes',
  'write:quotes',
  'read:crm',
  'write:crm',
  'read:analytics',
  'webhooks:manage',
  'api-keys:manage',
] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

// ─── DTOs ─────────────────────────────────────────────────────────────────────

export class CreateApiKeyDto {
  @ApiProperty({
    example: 'Production key for CRM sync',
    description: 'Human-readable label',
  })
  @IsString()
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({
    example: ['read:prospects', 'write:conversations'],
    description:
      'Permission scopes granted to this key. Defaults to read-only.',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scopes?: string[];

  @ApiPropertyOptional({ description: 'Optional description / usage notes' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({
    description:
      'Optional expiry date (ISO 8601). Omit for a non-expiring key.',
    example: '2027-01-01T00:00:00Z',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  expiresAt?: Date;

  @ApiPropertyOptional({
    description:
      'Per-minute rate limit (overrides global default). Null = global default.',
    example: 100,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  rateLimitPerMinute?: number;
}

/** Returned ONLY at creation — includes the raw key. Never persisted. */
export class CreateApiKeyResponseDto {
  @ApiProperty({ example: '3a4b5c6d-...' })
  id!: string;

  @ApiProperty({ example: 'Production key for CRM sync' })
  name!: string;

  @ApiProperty({
    example: 'sk_live_a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0',
    description:
      'The raw API key. Store this securely — it is shown ONCE and cannot be recovered.',
  })
  rawKey!: string;

  @ApiProperty({
    example: 'sk_live_a1b2c3',
    description: 'Key prefix for display purposes only',
  })
  keyPrefix!: string;

  @ApiProperty({
    example: ['read:prospects', 'write:conversations'],
    type: [String],
  })
  scopes!: string[];

  @ApiProperty()
  createdAt!: Date;

  @ApiPropertyOptional()
  expiresAt?: Date | null;
}

/** Returned for list/detail — never includes the raw key or hash */
export class ApiKeyListItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({
    example: 'sk_live_a1b2c3',
    description: 'Prefix only — for identification',
  })
  keyPrefix!: string;

  @ApiProperty({ type: [String] })
  scopes!: string[];

  @ApiProperty()
  isActive!: boolean;

  @ApiPropertyOptional()
  expiresAt!: Date | null;

  @ApiPropertyOptional()
  lastUsedAt!: Date | null;

  @ApiProperty()
  requestCount!: string;

  @ApiPropertyOptional()
  description!: string | null;

  @ApiProperty()
  createdAt!: Date;
}

export class RevokeApiKeyResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'revoked' })
  status!: string;
}
