/**
 * Users controller (stub).
 * Exposes user management endpoints scoped to the current tenant.
 * Zero business logic — delegates to UsersService.
 * TODO: Implement in Step 3.x
 */
import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service';

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // TODO: GET    /users          — list users (paginated)
  // TODO: GET    /users/:id      — get user by ID
  // TODO: POST   /users          — create user (admin)
  // TODO: PATCH  /users/:id      — update user
  // TODO: DELETE /users/:id      — deactivate user
  // TODO: PATCH  /users/:id/role — update user role
}
