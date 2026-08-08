/**
 * AssignProspectDto — validated payload for PATCH /api/v1/prospects/:id/assign.
 */
import { IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class AssignProspectDto {
  @ApiProperty({ description: 'UUID of the commercial user to assign' })
  @IsUUID()
  assignedToId!: string;
}
