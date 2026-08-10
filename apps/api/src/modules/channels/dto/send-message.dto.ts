/**
 * DTOs for the Channels module.
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ChannelType } from '../interfaces/channel-handler.interface';

export class SendMessageDto {
  @ApiProperty({
    enum: ChannelType,
    example: ChannelType.EMAIL,
    description: 'Target channel to send the message through',
  })
  @IsEnum(ChannelType)
  channel!: ChannelType;

  @ApiProperty({
    example: 'customer@example.com',
    description:
      'Channel-specific recipient address (email, phone number, page-scoped ID, etc.)',
  })
  @IsString()
  to!: string;

  @ApiProperty({
    example: 'Hello! How can I help you today?',
    description: 'Plain-text message body',
  })
  @IsString()
  body!: string;

  @ApiPropertyOptional({
    example: 'Re: Your recent inquiry',
    description: 'Email subject (only applicable for the email channel)',
  })
  @IsOptional()
  @IsString()
  subject?: string;

  @ApiPropertyOptional({
    example: '<message-id@example.com>',
    description:
      'External message ID to thread the reply against (email In-Reply-To)',
  })
  @IsOptional()
  @IsString()
  replyToMessageId?: string;
}
