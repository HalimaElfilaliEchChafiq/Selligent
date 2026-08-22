import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PartialType } from '@nestjs/swagger';
import { CreateEmailTemplateDto } from './create-email-template.dto';
import { EmailTemplateStatus } from '../entities/email-template.entity';

export class UpdateEmailTemplateDto extends PartialType(
  CreateEmailTemplateDto,
) {
  @ApiPropertyOptional({
    enum: EmailTemplateStatus,
    description: 'Template lifecycle status',
  })
  @IsOptional()
  @IsEnum(EmailTemplateStatus)
  status?: EmailTemplateStatus;
}
