import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UploadDocumentDto {
  @ApiPropertyOptional({
    description: 'Override the document display name (defaults to filename)',
    example: 'Q4 Sales Report',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  name?: string;
}
