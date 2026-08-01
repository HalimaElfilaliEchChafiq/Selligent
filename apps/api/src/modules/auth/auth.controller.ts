/**
 * Auth controller (stub).
 * Exposes authentication endpoints: register, login, logout, refresh, me.
 * Zero business logic — delegates entirely to AuthService.
 * TODO: Implement in Step 3.x
 */
import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // TODO: POST /auth/register
  // TODO: POST /auth/login
  // TODO: POST /auth/logout
  // TODO: POST /auth/refresh
  // TODO: GET  /auth/me
}
