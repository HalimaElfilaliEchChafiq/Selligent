import { IsUrl, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ScrapeUrlDto {
  @ApiProperty({
    description: 'The URL to scrape and index',
    example: 'https://docs.example.com/api-reference',
  })
  @IsUrl({ require_tld: false })
  url!: string;

  @ApiPropertyOptional({
    description:
      'Optional display name for the document (defaults to page title or URL)',
    example: 'API Reference Docs',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  name?: string;
}
