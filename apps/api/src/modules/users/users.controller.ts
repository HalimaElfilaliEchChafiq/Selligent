/**
 * UsersController — HTTP layer for user management endpoints.
 *
 * Route prefix: /api/v1/users (configured via global prefix in main.ts)
 *
 * Guards (applied globally via APP_GUARD in AppModule — no @UseGuards needed here):
 *  - JwtAuthGuard:      All routes require a valid JWT unless @Public()
 *  - PermissionsGuard:  Routes with @Permissions() enforce role-based access
 *
 * Endpoints:
 *  GET    /users                  — List users (paginated + filtered)     [user:read]
 *  GET    /users/:id              — Get user by ID                        [user:read]
 *  POST   /users/invite           — Invite a team member via email        [user:invite]
 *  PATCH  /users/:id              — Update user profile                   [user:write]
 *  PATCH  /users/:id/role         — Change user role                      [user:manage]
 *  DELETE /users/:id              — Deactivate user (soft-delete)         [user:manage]
 *  POST   /users/accept-invitation — Accept invite, set password          [Public]
 *
 * Zero business logic here — all decisions live in UsersService.
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { UsersService } from './users.service';
import { InviteUserDto } from './dto/invite-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';

import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { User } from './entities/user.entity';

@ApiTags('Users')
@Controller('users')
@ApiBearerAuth('accessToken')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // ─────────────────────────────────────────────────────────────────────────────
  // GET /users — List users (paginated)
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Return a paginated list of users scoped to the current tenant.
   * Supports optional filtering by search term, role, and status.
   */
  @Get()
  @Permissions('user:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List users',
    description:
      'Returns a paginated list of users in the current tenant. Supports search, role, and status filters.',
  })
  @ApiResponse({ status: 200, description: 'Paginated user list returned' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async findAll(
    @CurrentTenant() tenantId: string,
    @Query() query: ListUsersQueryDto,
  ) {
    return this.usersService.findAll(tenantId, query);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // POST /users/invite — Invite a team member
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Invite a new team member by email.
   *
   * Creates the user with status=INVITED and sends an invitation email via
   * Mailpit (in development). The invitee follows the link in the email and
   * calls POST /users/accept-invitation to set their password.
   */
  @Post('invite')
  @Permissions('user:invite')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Invite a team member',
    description:
      'Creates a user with status=INVITED and sends an invitation email. The invitee must call POST /users/accept-invitation to activate their account.',
  })
  @ApiResponse({ status: 201, description: 'User invited successfully' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  @ApiResponse({
    status: 409,
    description: 'Email already exists in this tenant',
  })
  async invite(
    @Body() dto: InviteUserDto,
    @CurrentUser() currentUser: User,
    @CurrentTenant() tenantId: string,
  ) {
    return this.usersService.invite(dto, currentUser.id, tenantId);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // POST /users/accept-invitation — Public: accept invite + set password
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Accept a team invitation.
   *
   * This is a public endpoint — no JWT is required. The caller supplies the
   * invitation token (received in the email) and their chosen password.
   * On success the account status changes from INVITED → ACTIVE.
   */
  @Post('accept-invitation')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Accept a team invitation',
    description:
      'Public endpoint. Verifies the invitation token and sets the user password, activating the account.',
  })
  @ApiResponse({
    status: 200,
    description: 'Invitation accepted — account is now active',
  })
  @ApiResponse({ status: 400, description: 'Validation error or already used' })
  @ApiResponse({
    status: 401,
    description: 'Invalid or expired invitation token',
  })
  @ApiResponse({ status: 404, description: 'User not found' })
  async acceptInvitation(@Body() dto: AcceptInvitationDto) {
    return this.usersService.acceptInvitation(dto);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // GET /users/:id — Get a single user
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Return a single user by ID, scoped to the current tenant.
   */
  @Get(':id')
  @Permissions('user:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get user by ID',
    description: 'Returns a single user scoped to the current tenant.',
  })
  @ApiParam({ name: 'id', description: 'User UUID', type: String })
  @ApiResponse({ status: 200, description: 'User returned' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenantId: string,
  ) {
    return this.usersService.findById(id, tenantId);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // PATCH /users/:id — Update user profile
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Update a user's profile fields (name, phone, avatar).
   * Only the fields provided in the request body are changed.
   */
  @Patch(':id')
  @Permissions('user:write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update user profile',
    description:
      'Partial update of name, phone, and avatar URL. Only supplied fields are changed.',
  })
  @ApiParam({ name: 'id', description: 'User UUID', type: String })
  @ApiResponse({ status: 200, description: 'User profile updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentTenant() tenantId: string,
  ) {
    return this.usersService.update(id, dto, tenantId);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // PATCH /users/:id/role — Change user role
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Change the role of a user within the tenant.
   * Requires user:manage permission (Company Admin or SaaS Admin only).
   */
  @Patch(':id/role')
  @Permissions('user:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Change user role',
    description: 'Update the role of a user. Requires user:manage permission.',
  })
  @ApiParam({ name: 'id', description: 'User UUID', type: String })
  @ApiResponse({ status: 200, description: 'Role updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async updateRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser() currentUser: User,
    @CurrentTenant() tenantId: string,
  ) {
    return this.usersService.updateRole(id, dto, tenantId, currentUser.id);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // DELETE /users/:id — Deactivate user
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Deactivate a user (soft-delete equivalent).
   *
   * Sets the user's status to DEACTIVATED and revokes all their active
   * refresh tokens, forcing an immediate logout from all devices.
   * The user row is NOT deleted from the database.
   */
  @Delete(':id')
  @Permissions('user:manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Deactivate a user',
    description:
      'Sets user status to DEACTIVATED and revokes all active JWT sessions. The record is preserved in the database.',
  })
  @ApiParam({ name: 'id', description: 'User UUID', type: String })
  @ApiResponse({ status: 204, description: 'User deactivated' })
  @ApiResponse({
    status: 400,
    description: 'Already deactivated or self-deactivation attempt',
  })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async deactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() currentUser: User,
    @CurrentTenant() tenantId: string,
  ): Promise<void> {
    await this.usersService.deactivate(id, tenantId, currentUser.id);
  }
}
