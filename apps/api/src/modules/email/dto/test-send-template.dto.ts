import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsObject } from 'class-validator';

export class TestSendTemplateDto {
  @ApiProperty({ description: 'Recipient email for the test send' })
  @IsEmail()
  recipientEmail!: string;

  @ApiProperty({
    description: 'Variable values to substitute in the template',
    example: { firstName: 'Test', companyName: 'Demo Corp' },
  })
  @IsObject()
  variables!: Record<string, string>;
}
