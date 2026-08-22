import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto';
import {
  EmailTemplateStatus,
  EmailTemplateType,
} from '../entities/email-template.entity';

export class ListEmailTemplatesQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: EmailTemplateType })
  @IsOptional()
  @IsEnum(EmailTemplateType)
  type?: EmailTemplateType;

  @ApiPropertyOptional({ enum: EmailTemplateStatus })
  @IsOptional()
  @IsEnum(EmailTemplateStatus)
  status?: EmailTemplateStatus;

  @ApiPropertyOptional({ description: 'Search by name or subject' })
  @IsOptional()
  @IsString()
  search?: string;
}
