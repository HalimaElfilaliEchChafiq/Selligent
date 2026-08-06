/**
 * JWT Refresh Token Passport strategy.
 *
 * Reads the opaque refresh token from the `refreshToken` httpOnly cookie,
 * verifies its JWT wrapper signature (used only as a transport mechanism —
 * the real validation happens in AuthService.refreshTokens against the DB),
 * and attaches both the decoded payload and the raw token string to
 * request.user so the controller can invoke token rotation.
 */
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';

import {
  JwtPayload,
  JwtRefreshPayload,
} from '../interfaces/jwt-payload.interface';

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(
  Strategy,
  'jwt-refresh',
) {
  constructor(configService: ConfigService) {
    super({
      // Extract the raw refresh token from the httpOnly cookie
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: Request): string | null => {
          return (
            (req?.cookies as Record<string, string>)?.['refreshToken'] ?? null
          );
        },
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('jwt.refreshSecret') || '',
      passReqToCallback: true,
    });
  }

  /**
   * Called after the refresh token JWT signature is verified.
   * Attaches the raw token string to the payload so AuthService can
   * look it up in the database and perform rotation.
   *
   * @param req     - Express request (needed to read the raw cookie value)
   * @param payload - Decoded JWT payload from the refresh token
   * @throws UnauthorizedException if refresh token cookie is missing
   */
  validate(req: Request, payload: JwtPayload): JwtRefreshPayload {
    const rawToken = (req?.cookies as Record<string, string>)?.['refreshToken'];

    if (!rawToken) {
      throw new UnauthorizedException({
        message: 'Refresh token is missing',
        error: 'MISSING_REFRESH_TOKEN',
      });
    }

    return { ...payload, refreshToken: rawToken };
  }
}
