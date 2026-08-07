/**
 * DTO for changing a user's role.
 * Used by PATCH /api/v1/users/:id/role (requires users:manage permission).
 */
import { IsEnum, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '../entities/user.entity';

export class UpdateRoleDto {
  @ApiProperty({
    enum: UserRole,
    example: UserRole.COMPANY_ADMIN,
    description: 'New role to assign to the user',
  })
  @IsEnum(UserRole, { message: 'role must be a valid UserRole' })
  @IsNotEmpty()
  role!: UserRole;
}
