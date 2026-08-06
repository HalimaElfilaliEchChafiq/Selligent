/**
 * AuthModule — wires together all authentication providers, strategies,
 * and repository dependencies.
 *
 * Registered providers:
 *  - AuthService        — business logic (register, login, refresh, logout)
 *  - JwtStrategy        — Passport strategy for access token validation
 *  - JwtRefreshStrategy — Passport strategy for refresh token rotation
 *
 * TypeORM features:
 *  - User           — for credential lookup + lockout counter updates
 *  - RefreshToken   — for storing / revoking hashed refresh tokens
 *  - AuditLog       — for writing immutable auth event records
 *
 * JwtModule uses HS256 with the access secret from ConfigService.
 * The refresh strategy uses its own separate secret (JWT_REFRESH_SECRET).
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtRefreshStrategy } from './strategies/jwt-refresh.strategy';

import { User } from '../users/entities/user.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';

@Module({
  imports: [
    // ── TypeORM repositories ───────────────────────────────────────────────
    TypeOrmModule.forFeature([User, RefreshToken, AuditLog]),

    // ── Passport (default strategy: jwt) ──────────────────────────────────
    PassportModule.register({ defaultStrategy: 'jwt' }),

    // ── JWT (access tokens) ────────────────────────────────────────────────
    // The refresh strategy is configured independently in JwtRefreshStrategy
    // using its own secret; this registration covers access token signing only.
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('jwt.accessSecret'),
        signOptions: {
          // Cast required: @nestjs/jwt v11 expects StringValue, not plain string
          expiresIn: (configService.get<string>('jwt.accessExpiration') ??
            '15m') as unknown as number,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, JwtRefreshStrategy],
  exports: [AuthService, JwtStrategy, PassportModule, JwtModule],
})
export class AuthModule {}
