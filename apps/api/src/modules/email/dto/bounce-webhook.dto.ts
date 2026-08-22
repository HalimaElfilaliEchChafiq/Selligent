import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsOptional, IsString } from 'class-validator';
import { EmailBounceType } from '../entities/email-event.entity';

/**
 * Generic bounce webhook payload.
 * Designed to accept payloads from SES, SendGrid, Mailgun, etc.
 * The controller normalizes ESP-specific formats into this shape.
 */
export class BounceWebhookDto {
  @ApiProperty({ description: 'Bounced recipient email' })
  @IsEmail()
  recipientEmail!: string;

  @ApiPropertyOptional({
    enum: EmailBounceType,
    description: 'Hard or soft bounce',
  })
  @IsOptional()
  @IsEnum(EmailBounceType)
  bounceType?: EmailBounceType;

  @ApiPropertyOptional({ description: 'Bounce reason / diagnostic code' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'Original message ID from send' })
  @IsOptional()
  @IsString()
  messageId?: string;

  @ApiPropertyOptional({ description: 'ESP provider name' })
  @IsOptional()
  @IsString()
  provider?: string;
}

/**
 * Generic complaint webhook payload.
 */
export class ComplaintWebhookDto {
  @ApiProperty({ description: 'Complainant email' })
  @IsEmail()
  recipientEmail!: string;

  @ApiPropertyOptional({ description: 'Complaint feedback type' })
  @IsOptional()
  @IsString()
  feedbackType?: string;

  @ApiPropertyOptional({ description: 'Original message ID from send' })
  @IsOptional()
  @IsString()
  messageId?: string;

  @ApiPropertyOptional({ description: 'ESP provider name' })
  @IsOptional()
  @IsString()
  provider?: string;
}
