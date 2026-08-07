/**
 * Users module.
 *
 * Wires together:
 *  - TypeORM repositories: User, RefreshToken (to revoke on deactivate), AuditLog
 *  - JwtModule (re-used from AuthModule) for signing/verifying invitation tokens
 *  - EmailModule for sending invitation emails
 *  - UsersController + UsersService
 *
 * Exports UsersService and the User TypeORM feature so AuthModule (and other
 * feature modules) can inject the service and the repository without circular deps.
 */
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { UsersController } from './users.controller';
import { UsersService } from './users.service';

import { User } from './entities/user.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [
    // ── TypeORM repositories ───────────────────────────────────────────────
    TypeOrmModule.forFeature([User, RefreshToken, AuditLog]),

    // ── JWT (for signing/verifying invitation tokens) ──────────────────────
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('jwt.accessSecret'),
        signOptions: {
          expiresIn: (configService.get<string>('jwt.accessExpiration') ??
            '15m') as unknown as number,
        },
      }),
    }),

    // ── Email (Mailpit in dev) ─────────────────────────────────────────────
    EmailModule,
  ],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService, TypeOrmModule],
})
export class UsersModule {}
