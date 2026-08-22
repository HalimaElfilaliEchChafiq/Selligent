import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class EnrollProspectDto {
  @ApiProperty({ description: 'Prospect ID to enroll in the sequence' })
  @IsUUID()
  prospectId!: string;
}
