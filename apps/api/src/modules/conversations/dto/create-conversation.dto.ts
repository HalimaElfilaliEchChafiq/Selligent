import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ConversationChannel } from '../entities/conversation.entity';

export class CreateConversationDto {
  @ApiProperty({ description: 'Prospect UUID to create conversation for' })
  @IsUUID()
  prospectId!: string;

  @ApiProperty({
    enum: ConversationChannel,
    description: 'Communication channel',
  })
  @IsEnum(ConversationChannel)
  channel!: ConversationChannel;

  @ApiPropertyOptional({
    description: 'Conversation subject/title',
    maxLength: 500,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  subject?: string;
}
