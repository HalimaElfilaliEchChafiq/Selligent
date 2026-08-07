/**
 * Query DTO for listing users.
 * Used by GET /api/v1/users (requires users:read permission).
 * Extends PaginationDto with optional search, role, and status filters.
 */
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../../common/dto/pagination.dto';
import { UserRole, UserStatus } from '../entities/user.entity';

export class ListUsersQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    description:
      'Full-text search against firstName, lastName, and email (case-insensitive)',
    example: 'alice',
  })
  @IsString()
  @MaxLength(255)
  @IsOptional()
  search?: string;

  @ApiPropertyOptional({
    enum: UserRole,
    description: 'Filter by role',
    example: UserRole.COMMERCIAL,
  })
  @IsEnum(UserRole, { message: 'role must be a valid UserRole' })
  @IsOptional()
  role?: UserRole;

  @ApiPropertyOptional({
    enum: UserStatus,
    description: 'Filter by account status',
    example: UserStatus.ACTIVE,
  })
  @IsEnum(UserStatus, { message: 'status must be a valid UserStatus' })
  @IsOptional()
  status?: UserStatus;
}
