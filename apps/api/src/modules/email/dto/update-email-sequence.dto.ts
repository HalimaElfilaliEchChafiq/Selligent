import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PartialType } from '@nestjs/swagger';
import { CreateEmailSequenceDto } from './create-email-sequence.dto';
import { EmailSequenceStatus } from '../entities/email-sequence.entity';

export class UpdateEmailSequenceDto extends PartialType(
  CreateEmailSequenceDto,
) {
  @ApiPropertyOptional({
    enum: EmailSequenceStatus,
    description: 'Sequence lifecycle status',
  })
  @IsOptional()
  @IsEnum(EmailSequenceStatus)
  status?: EmailSequenceStatus;
}
