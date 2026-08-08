/**
 * CreateNoteDto — validated payload for POST /api/v1/prospects/:id/notes.
 */
import { IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateNoteDto {
  @ApiProperty({
    description: 'Note content (plain text or markdown)',
    example:
      'Called prospect — interested in Enterprise plan, will follow up next week.',
    minLength: 1,
    maxLength: 5000,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  content!: string;
}
