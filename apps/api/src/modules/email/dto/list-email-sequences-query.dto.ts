import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto';
import {
  EmailSequenceStatus,
  EmailSequenceTrigger,
} from '../entities/email-sequence.entity';

export class ListEmailSequencesQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: EmailSequenceStatus })
  @IsOptional()
  @IsEnum(EmailSequenceStatus)
  status?: EmailSequenceStatus;

  @ApiPropertyOptional({ enum: EmailSequenceTrigger })
  @IsOptional()
  @IsEnum(EmailSequenceTrigger)
  trigger?: EmailSequenceTrigger;
}
