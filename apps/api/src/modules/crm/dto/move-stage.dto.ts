import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class MoveStageDto {
  @ApiProperty({ description: 'ID of the target pipeline stage' })
  @IsUUID()
  stageId!: string;
}
