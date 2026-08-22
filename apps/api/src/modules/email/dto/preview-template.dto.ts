import { ApiProperty } from '@nestjs/swagger';
import { IsObject } from 'class-validator';

export class PreviewTemplateDto {
  @ApiProperty({
    description: 'Variable values to substitute in the template',
    example: { firstName: 'John', companyName: 'Acme Corp' },
  })
  @IsObject()
  variables!: Record<string, string>;
}
