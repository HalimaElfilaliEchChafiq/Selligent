/**
 * DTO for initiating a password reset.
 * Triggers a password-reset email to the provided address.
 */
import { IsEmail, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResetPasswordDto {
  @ApiProperty({
    example: 'alice@acme.com',
    description: 'Email address associated with the account',
  })
  @IsEmail({}, { message: 'email must be a valid email address' })
  @IsNotEmpty()
  email!: string;
}
