import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

/** Electronic signature: the prospect types their full name to accept. */
export class AcceptQuotePublicDto {
  @ApiProperty({ example: 'Karim El Idrissi' })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  signerName!: string;
}
