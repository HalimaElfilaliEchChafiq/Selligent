import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class DomainCheckDto {
  @ApiProperty({
    description: 'Domain to check for SPF/DKIM/DMARC records',
    example: 'example.com',
  })
  @IsString()
  @MaxLength(255)
  domain!: string;
}
