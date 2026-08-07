/**
 * DTO for inviting a new team member.
 * Used by POST /api/v1/users/invite (requires users:invite permission).
 */
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '../entities/user.entity';

export class InviteUserDto {
  @ApiProperty({
    example: 'bob@acme.com',
    description: 'Email address of the person to invite',
  })
  @IsEmail({}, { message: 'email must be a valid email address' })
  @IsNotEmpty()
  email!: string;

  @ApiProperty({
    enum: UserRole,
    example: UserRole.COMMERCIAL,
    description: 'Role to assign to the invited user',
  })
  @IsEnum(UserRole, { message: 'role must be a valid UserRole' })
  @IsNotEmpty()
  role!: UserRole;

  @ApiPropertyOptional({
    example: 'Bob',
    description: 'First name of the invited user',
  })
  @IsString()
  @MaxLength(100)
  @IsOptional()
  firstName?: string;

  @ApiPropertyOptional({
    example: 'Smith',
    description: 'Last name of the invited user',
  })
  @IsString()
  @MaxLength(100)
  @IsOptional()
  lastName?: string;
}
