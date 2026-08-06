/**
 * DTO for user registration.
 * Creates a new tenant and admin user atomically.
 */
import {
  IsEmail,
  IsString,
  MinLength,
  Matches,
  IsNotEmpty,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty({ example: 'alice@acme.com', description: 'User email address' })
  @IsEmail({}, { message: 'email must be a valid email address' })
  @IsNotEmpty()
  email!: string;

  /**
   * Password must be at least 8 characters and contain at least one uppercase
   * letter, one lowercase letter, one digit, and one special character.
   */
  @ApiProperty({
    example: 'Passw0rd!',
    description:
      'Min 8 chars, requires uppercase, lowercase, digit, and special character',
    minLength: 8,
  })
  @IsString()
  @MinLength(8, { message: 'password must be at least 8 characters' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).+$/, {
    message:
      'password must contain at least one uppercase letter, one lowercase letter, one digit, and one special character',
  })
  password!: string;

  @ApiProperty({ example: 'Alice', description: 'First name' })
  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @ApiProperty({ example: 'Smith', description: 'Last name' })
  @IsString()
  @IsNotEmpty()
  lastName!: string;

  @ApiProperty({
    example: 'Acme Corp',
    description: 'Company name — creates a new tenant',
  })
  @IsString()
  @IsNotEmpty()
  companyName!: string;
}
