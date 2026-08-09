import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreatePipelineStageDto {
  @ApiProperty({ description: 'Name of the stage', example: 'Lead' })
  @IsString()
  @MaxLength(100)
  name!: string;

  @ApiProperty({ description: 'Position/order in the pipeline', example: 1 })
  @IsInt()
  @Min(1)
  position!: number;

  @ApiPropertyOptional({ description: 'Hex color code', example: '#FF0000' })
  @IsOptional()
  @IsString()
  @MaxLength(7)
  color?: string;

  @ApiPropertyOptional({
    description: 'Default probability (0-100)',
    example: 10,
    default: 0,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  probability?: number;

  @ApiPropertyOptional({
    description: 'Whether this stage indicates a won deal',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isWon?: boolean;

  @ApiPropertyOptional({
    description: 'Whether this stage indicates a lost deal',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isLost?: boolean;

  @ApiPropertyOptional({
    description: 'Whether this stage is currently active',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
