import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  EmailTemplateType,
  EmailTemplateVariable,
} from '../entities/email-template.entity';

export class TemplateVariableDto implements EmailTemplateVariable {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  defaultValue?: string;

  @ApiPropertyOptional()
  @IsOptional()
  required?: boolean;
}

export class CreateEmailTemplateDto {
  @ApiProperty({ description: 'Template name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ description: 'Email subject line (supports {{variables}})' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  subject!: string;

  @ApiPropertyOptional({ description: 'Preview text shown in email clients' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  previewText?: string;

  @ApiPropertyOptional({
    enum: EmailTemplateType,
    default: EmailTemplateType.TRANSACTIONAL,
  })
  @IsOptional()
  @IsEnum(EmailTemplateType)
  type?: EmailTemplateType;

  @ApiProperty({ description: 'HTML email body (supports {{variables}})' })
  @IsString()
  @IsNotEmpty()
  htmlContent!: string;

  @ApiPropertyOptional({ description: 'Plain-text fallback body' })
  @IsOptional()
  @IsString()
  textContent?: string;

  @ApiPropertyOptional({
    type: [TemplateVariableDto],
    description: 'Declared template variables',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TemplateVariableDto)
  variables?: TemplateVariableDto[];

  @ApiPropertyOptional({ default: 'en' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;

  @ApiPropertyOptional({ type: [String], description: 'Categorization tags' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}
