/**
 * DTO for user login.
 * Supports optional MFA TOTP code for two-factor authentication.
 */
import {
  IsEmail,
  IsString,
  IsOptional,
  Length,
  IsNotEmpty,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'alice@acme.com', description: 'User email address' })
  @IsEmail({}, { message: 'email must be a valid email address' })
  @IsNotEmpty()
  email!: string;

  @ApiProperty({ example: 'Passw0rd!', description: 'User password' })
  @IsString()
  @IsNotEmpty()
  password!: string;

  @ApiPropertyOptional({
    example: '123456',
    description: 'Six-digit TOTP code (required if MFA is enabled)',
    minLength: 6,
    maxLength: 6,
  })
  @IsOptional()
  @IsString()
  @Length(6, 6, { message: 'mfaCode must be exactly 6 characters' })
  mfaCode?: string;
}
