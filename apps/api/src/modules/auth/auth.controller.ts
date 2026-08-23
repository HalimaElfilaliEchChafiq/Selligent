/**
 * AuthController — HTTP layer for all authentication endpoints.
 *
 * Route prefix: POST /api/v1/auth/* (configured via global prefix in main.ts)
 *
 * Endpoints:
 *  POST   /auth/register  — Create tenant + admin user, return tokens
 *  POST   /auth/login     — Validate credentials, issue tokens, set cookie
 *  POST   /auth/refresh   — Rotate refresh token pair (reads from cookie)
 *  POST   /auth/logout    — Revoke all sessions, clear cookie
 *  GET    /auth/me        — Return current user profile from JWT
 *
 * Zero business logic here — all decisions live in AuthService.
 */
import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiCookieAuth,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Request, Response } from 'express';

import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import {
  JwtRefreshPayload,
  UserProfile,
} from './interfaces/jwt-payload.interface';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { User } from '../users/entities/user.entity';
import { Throttle } from '@nestjs/throttler';

/** Refresh token cookie name. */
const REFRESH_COOKIE = 'refreshToken';

/** Seven days in milliseconds — matches JWT_REFRESH_EXPIRATION. */
const REFRESH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

@ApiTags('Auth')
@Controller('auth')
@Throttle({ auth: { limit: 20, ttl: 60_000 } })
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // ─────────────────────────────────────────────────────────────────────────────
  // POST /auth/register
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Register a new company and its first admin user.
   *
   * Creates a Tenant + User atomically in a DB transaction, hashes the
   * password with bcrypt (cost 12), and returns a JWT access token plus
   * sets the refresh token as an httpOnly cookie.
   */
  @Post('register')
  @Public()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Register a new tenant and admin user',
    description:
      'Creates a company (tenant) and its first admin user atomically. Returns JWT access token and sets refresh token cookie.',
  })
  @ApiResponse({
    status: 201,
    description: 'Registration successful — tokens returned',
  })
  @ApiResponse({ status: 409, description: 'Email already registered' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string; expiresIn: number; user: UserProfile }> {
    const { tokens, user } = await this.authService.register(dto, req);

    this.setRefreshCookie(res, tokens.refreshToken, req);

    return {
      accessToken: tokens.accessToken,
      expiresIn: tokens.expiresIn,
      user,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // POST /auth/login
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Authenticate with email + password (+ optional MFA code).
   *
   * On success: returns access token in the response body and sets the
   * refresh token as an httpOnly, SameSite=Strict cookie.
   * On failure: returns 401 with an `error` code in the response body.
   * After 5 consecutive failures the account is locked for 15 minutes.
   */
  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Login with email and password',
    description:
      'Returns a JWT access token and sets an httpOnly refresh token cookie. Account locks for 15 min after 5 failed attempts.',
  })
  @ApiResponse({ status: 200, description: 'Login successful' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  @ApiResponse({ status: 403, description: 'Account locked' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string; expiresIn: number; user: UserProfile }> {
    const { tokens, user } = await this.authService.login(dto, req);

    this.setRefreshCookie(res, tokens.refreshToken, req);

    return {
      accessToken: tokens.accessToken,
      expiresIn: tokens.expiresIn,
      user,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // POST /auth/refresh
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Rotate the refresh token pair.
   *
   * Reads the refresh token from the httpOnly cookie. Verifies it against
   * the database, revokes the old token (one-use rotation), issues a new
   * access + refresh pair, and updates the cookie.
   *
   * Protected by the jwt-refresh Passport strategy — Passport validates the
   * JWT wrapper and attaches the raw token + payload to req.user before this
   * handler runs.
   */
  @Post('refresh')
  @Public()
  @UseGuards(AuthGuard('jwt-refresh'))
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('refreshToken')
  @ApiOperation({
    summary: 'Rotate JWT tokens using the refresh token cookie',
    description:
      'Issues a new access token and rotates the refresh token. Old refresh token is immediately revoked.',
  })
  @ApiResponse({ status: 200, description: 'Tokens rotated successfully' })
  @ApiResponse({ status: 401, description: 'Invalid or expired refresh token' })
  async refresh(
    @CurrentUser() payload: JwtRefreshPayload,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string; expiresIn: number }> {
    const newTokens = await this.authService.refreshTokens(
      payload.refreshToken,
      payload.sub,
      req,
    );

    this.setRefreshCookie(res, newTokens.refreshToken, req);

    return {
      accessToken: newTokens.accessToken,
      expiresIn: newTokens.expiresIn,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // POST /auth/logout
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Revoke all refresh tokens for the current user (logout from all devices).
   *
   * Clears the refresh token cookie on the client and marks every active
   * refresh token in the database as revoked. Requires a valid access token.
   */
  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('accessToken')
  @ApiOperation({
    summary: 'Logout — revoke all sessions',
    description:
      'Revokes all active refresh tokens for the authenticated user and clears the refresh token cookie.',
  })
  @ApiResponse({ status: 200, description: 'Logout successful' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async logout(
    @CurrentUser() user: User,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ message: string }> {
    await this.authService.logout(user.id);
    this.clearRefreshCookie(res);
    return { message: 'Logged out successfully' };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // GET /auth/me
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Return the current authenticated user's profile.
   *
   * The user is hydrated from the database by JwtStrategy.validate() and
   * attached to request.user — this handler simply serialises it.
   * Returns 401 if the access token is expired or invalid.
   */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('accessToken')
  @ApiOperation({
    summary: 'Get current user profile',
    description:
      "Returns the authenticated user's profile derived from the JWT. Returns 401 if token is expired or invalid.",
  })
  @ApiResponse({ status: 200, description: 'User profile returned' })
  @ApiResponse({ status: 401, description: 'Invalid or expired access token' })
  me(@CurrentUser() user: User): UserProfile {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      tenantId: user.tenantId,
      status: user.status,
      mfaEnabled: user.mfaEnabled,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Private helpers
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Set the refresh token as an httpOnly, SameSite=Strict cookie.
   * Uses `secure: true` in production to enforce HTTPS-only transmission.
   */
  private setRefreshCookie(
    res: Response,
    refreshToken: string,
    req: Request,
  ): void {
    const isProduction = process.env.NODE_ENV === 'production';

    res.cookie(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      sameSite: 'strict',
      secure: isProduction,
      maxAge: REFRESH_COOKIE_MAX_AGE,
      path: '/api/v1/auth',
    });
  }

  /**
   * Clear the refresh token cookie on logout.
   * Must use the same path/domain options used when setting it.
   */
  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/v1/auth',
    });
  }
}
