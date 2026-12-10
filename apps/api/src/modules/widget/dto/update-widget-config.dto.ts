import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

import type {
  WidgetBehavior,
  WidgetBranding,
  WidgetLocalisation,
} from '../entities/widget-config.entity';

/** Partial update of the tenant's chat widget configuration. */
export class UpdateWidgetConfigDto {
  @ApiPropertyOptional({ description: 'Enable or disable the widget' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    description: 'Domains allowed to embed the widget',
    example: ['atlas-solar.test'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedDomains?: string[];

  @ApiPropertyOptional({ example: { primaryColor: '#F59E0B' } })
  @IsOptional()
  @IsObject()
  branding?: WidgetBranding;

  @ApiPropertyOptional({ example: { position: 'bottom-right' } })
  @IsOptional()
  @IsObject()
  behavior?: WidgetBehavior;

  @ApiPropertyOptional({
    example: { greetingMessage: 'Bonjour ! Comment puis-je vous aider ?' },
  })
  @IsOptional()
  @IsObject()
  localisation?: WidgetLocalisation;

  @ApiPropertyOptional({
    description: 'Name the AI agent introduces itself with',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  aiPersonaName?: string;

  @ApiPropertyOptional({
    description: 'Extra instructions / company rules given to the AI agent',
  })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  aiPersonaPrompt?: string;
}
