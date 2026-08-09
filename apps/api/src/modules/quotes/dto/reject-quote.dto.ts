import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class RejectQuoteDto {
  @ApiPropertyOptional({
    description: 'Reason for rejection',
    example: 'Price too high',
  })
  @IsOptional()
  @IsString()
  reason?: string;
}
