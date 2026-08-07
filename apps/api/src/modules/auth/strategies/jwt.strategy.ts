/**
 * JWT Passport strategy.
 *
 * Extracts the Bearer token from the Authorization header, verifies its
 * signature against JWT_ACCESS_SECRET, then hydrates request.user with the
 * full User entity (minus password / mfaSecret) by looking up the subject
 * claim in the database.
 *
 * The returned object also includes a resolved `permissions` array derived
 * from the user's role, so PermissionsGuard can read it without a DB round-trip.
 */
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Repository } from 'typeorm';

import { User, UserStatus } from '../../users/entities/user.entity';
import {
  JwtPayload,
  ROLE_PERMISSIONS,
} from '../interfaces/jwt-payload.interface';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('jwt.accessSecret') || '',
    });
  }

  /**
   * Called by Passport after the JWT signature is verified.
   * Returns the user entity extended with a resolved `permissions` array.
   * This becomes `request.user` throughout the request lifecycle.
   *
   * @param payload - Decoded and verified JWT payload
   * @throws UnauthorizedException if user not found or inactive
   */
  async validate(
    payload: JwtPayload,
  ): Promise<User & { permissions: string[] }> {
    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
    });

    if (!user) {
      throw new UnauthorizedException({
        message: 'User not found',
        error: 'INVALID_TOKEN',
      });
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException({
        message: 'User account is not active',
        error: 'ACCOUNT_INACTIVE',
      });
    }

    // Resolve the full permissions set from the role and attach it so
    // PermissionsGuard can read it without a redundant role-map lookup.
    const permissions: string[] = ROLE_PERMISSIONS[user.role] ?? [];

    return { ...user, permissions };
  }
}
