import {
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// ─── Supported webhook event types ───────────────────────────────────────────

export enum WebhookEventType {
  PROSPECT_CREATED = 'prospect.created',
  PROSPECT_UPDATED = 'prospect.updated',
  CONVERSATION_STARTED = 'conversation.started',
  CONVERSATION_CLOSED = 'conversation.closed',
  QUOTE_CREATED = 'quote.created',
  QUOTE_ACCEPTED = 'quote.accepted',
  APPOINTMENT_BOOKED = 'appointment.booked',
  // System/test
  PING = 'ping',
}

export const ALL_WEBHOOK_EVENT_TYPES = Object.values(WebhookEventType);

// ─── Register / Update DTOs ───────────────────────────────────────────────────

export class RegisterWebhookDto {
  @ApiProperty({
    example: 'https://your-app.com/webhooks/selligent',
    description: 'HTTPS URL that will receive webhook POST requests',
  })
  @IsUrl({ protocols: ['https', 'http'], require_tld: false })
  @MaxLength(2048)
  url!: string;

  @ApiPropertyOptional({
    example: 'Production webhook for CRM sync',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({
    example: ['prospect.created', 'conversation.started'],
    description: 'List of event types this endpoint should receive',
    enum: WebhookEventType,
    isArray: true,
  })
  @IsArray()
  @IsEnum(WebhookEventType, { each: true })
  events!: WebhookEventType[];

  @ApiPropertyOptional({
    example: { 'X-Custom-Header': 'my-value' },
    description: 'Optional custom headers to include in every webhook request',
  })
  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @ApiPropertyOptional({
    example: 30,
    description: 'Request timeout in seconds (1–300)',
    default: 30,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(300)
  timeoutSeconds?: number;

  @ApiPropertyOptional({
    example: 5,
    description: 'Maximum number of delivery retry attempts (0–10)',
    default: 5,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  maxRetries?: number;
}

export class UpdateWebhookDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ protocols: ['https', 'http'], require_tld: false })
  @MaxLength(2048)
  url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({
    enum: WebhookEventType,
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @IsEnum(WebhookEventType, { each: true })
  events?: WebhookEventType[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(300)
  timeoutSeconds?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  maxRetries?: number;

  @ApiPropertyOptional({ enum: ['active', 'inactive'] })
  @IsOptional()
  @IsString()
  status?: 'active' | 'inactive';
}

// ─── Response DTOs ────────────────────────────────────────────────────────────

export class WebhookEndpointResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  url!: string;

  @ApiPropertyOptional()
  description!: string | null;

  @ApiProperty({ enum: ['active', 'inactive', 'failing'] })
  status!: string;

  @ApiProperty({ enum: WebhookEventType, isArray: true })
  events!: string[];

  @ApiProperty()
  timeoutSeconds!: number;

  @ApiProperty()
  maxRetries!: number;

  @ApiProperty()
  successCount!: number;

  @ApiProperty()
  failureCount!: number;

  @ApiPropertyOptional()
  lastTriggeredAt!: Date | null;

  @ApiPropertyOptional()
  lastErrorAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

/** Returned once at registration + secret rotation — signing secret never stored in plain text */
export class WebhookRegistrationResponseDto extends WebhookEndpointResponseDto {
  @ApiProperty({
    example: 'whsec_a1b2c3d4e5f6...',
    description:
      'HMAC signing secret. Store this securely — it is shown ONCE and cannot be recovered. ' +
      'Use it to verify the X-Selligent-Signature header on incoming webhook requests.',
  })
  signingSecret!: string;
}

export class WebhookDeliveryListItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  eventType!: string;

  @ApiProperty({ enum: ['pending', 'success', 'failed', 'retrying'] })
  status!: string;

  @ApiProperty()
  attemptNumber!: number;

  @ApiPropertyOptional()
  responseStatusCode!: number | null;

  @ApiPropertyOptional()
  responseTimeMs!: number | null;

  @ApiPropertyOptional()
  errorMessage!: string | null;

  @ApiPropertyOptional()
  deliveredAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;
}
