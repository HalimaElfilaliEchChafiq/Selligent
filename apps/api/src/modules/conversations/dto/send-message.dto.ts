import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SendMessageDto {
  @ApiProperty({ description: 'Conversation UUID', example: 'uuid-v4' })
  @IsUUID()
  conversationId!: string;

  @ApiProperty({
    description: 'Message content',
    minLength: 1,
    maxLength: 10000,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  content!: string;
}

export class TypingDto {
  @ApiProperty({ description: 'Conversation UUID' })
  @IsUUID()
  conversationId!: string;
}

export class JoinConversationDto {
  @ApiProperty({ description: 'Conversation UUID to join' })
  @IsUUID()
  conversationId!: string;
}

/** Reply written by a team member from the dashboard (human takeover). */
export class AgentReplyDto {
  @ApiProperty({
    description: 'Message content',
    minLength: 1,
    maxLength: 4000,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  content!: string;
}
