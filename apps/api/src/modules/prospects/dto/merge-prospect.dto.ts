/**
 * MergeProspectDto — validated payload for POST /api/v1/prospects/:id/merge.
 *
 * The :id param is the TARGET (surviving) prospect.
 * sourceProspectId is the duplicate that will be absorbed and soft-deleted.
 */
import { IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MergeProspectDto {
  @ApiProperty({
    description:
      'UUID of the source (duplicate) prospect to merge into the target',
  })
  @IsUUID()
  sourceProspectId!: string;
}
