/**
 * DTO for updating a user's profile.
 * Used by PATCH /api/v1/users/:id (requires users:write permission).
 * All fields are optional — only supplied fields are applied (partial update).
 */
import {
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Alice', description: 'First name' })
  @IsString()
  @MaxLength(100)
  @IsOptional()
  firstName?: string;

  @ApiPropertyOptional({ example: 'Smith', description: 'Last name' })
  @IsString()
  @MaxLength(100)
  @IsOptional()
  lastName?: string;

  @ApiPropertyOptional({
    example: '+33612345678',
    description: 'Phone number (E.164 format recommended)',
  })
  @IsString()
  @MaxLength(20)
  @Matches(/^[+\d\s\-().]{1,20}$/, {
    message: 'phone must be a valid phone number',
  })
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({
    example: 'https://cdn.example.com/avatar.jpg',
    description: 'Public URL of the user avatar image',
  })
  @IsUrl({}, { message: 'avatarUrl must be a valid URL' })
  @IsOptional()
  avatarUrl?: string;
}
