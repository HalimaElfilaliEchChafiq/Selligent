import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { WhatsAppTemplateCategory } from '../entities/whatsapp-template.entity';

// ─── Send Message ─────────────────────────────────────────────────────────────

export enum WhatsAppMessageType {
  TEXT = 'text',
  TEMPLATE = 'template',
  DOCUMENT = 'document',
  IMAGE = 'image',
  INTERACTIVE = 'interactive',
}

export class SendWhatsAppMessageDto {
  @ApiProperty({
    description: 'Recipient phone number (E.164 format, e.g. +1234567890)',
  })
  @IsString()
  @IsNotEmpty()
  phoneNumber!: string;

  @ApiPropertyOptional({
    enum: WhatsAppMessageType,
    default: WhatsAppMessageType.TEXT,
  })
  @IsOptional()
  @IsEnum(WhatsAppMessageType)
  type?: WhatsAppMessageType;

  @ApiPropertyOptional({ description: 'Text message body (for text type)' })
  @IsOptional()
  @IsString()
  text?: string;

  @ApiPropertyOptional({ description: 'Template name (for template type)' })
  @IsOptional()
  @IsString()
  templateName?: string;

  @ApiPropertyOptional({ description: 'Template language code (e.g. en_US)' })
  @IsOptional()
  @IsString()
  templateLanguage?: string;

  @ApiPropertyOptional({
    description: 'Template variable values for positional substitution',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  templateVariables?: string[];

  @ApiPropertyOptional({ description: 'Document URL (for document type)' })
  @IsOptional()
  @IsString()
  documentUrl?: string;

  @ApiPropertyOptional({ description: 'Document filename' })
  @IsOptional()
  @IsString()
  documentFilename?: string;

  @ApiPropertyOptional({ description: 'Document caption' })
  @IsOptional()
  @IsString()
  documentCaption?: string;

  @ApiPropertyOptional({ description: 'Image URL (for image type)' })
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional({ description: 'Image caption' })
  @IsOptional()
  @IsString()
  imageCaption?: string;

  @ApiPropertyOptional({ description: 'Prospect ID (for tracking)' })
  @IsOptional()
  @IsUUID()
  prospectId?: string;
}

// ─── Create Template ──────────────────────────────────────────────────────────

export class CreateWhatsAppTemplateDto {
  @ApiProperty({ description: 'Template name (lowercase, underscores only)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  name!: string;

  @ApiPropertyOptional({ default: 'en_US' })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiPropertyOptional({
    enum: WhatsAppTemplateCategory,
    default: WhatsAppTemplateCategory.UTILITY,
  })
  @IsOptional()
  @IsEnum(WhatsAppTemplateCategory)
  category?: WhatsAppTemplateCategory;

  @ApiProperty({
    description: 'Template components (header, body, footer, buttons)',
  })
  @IsArray()
  components!: Array<Record<string, unknown>>;
}

// ─── Schedule Follow-Up ───────────────────────────────────────────────────────

export class ScheduleFollowUpDto {
  @ApiProperty({ description: 'Recipient phone number (E.164)' })
  @IsString()
  @IsNotEmpty()
  phoneNumber!: string;

  @ApiProperty({ description: 'Template name for the follow-up message' })
  @IsString()
  @IsNotEmpty()
  templateName!: string;

  @ApiPropertyOptional({ description: 'Template language', default: 'en_US' })
  @IsOptional()
  @IsString()
  templateLanguage?: string;

  @ApiPropertyOptional({
    description: 'Template variable values',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  templateVariables?: string[];

  @ApiProperty({ description: 'Delay in minutes before sending' })
  delayMinutes!: number;

  @ApiPropertyOptional({ description: 'Prospect ID (for tracking)' })
  @IsOptional()
  @IsUUID()
  prospectId?: string;
}
