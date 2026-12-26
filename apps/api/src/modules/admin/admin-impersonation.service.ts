/**
 * AdminImpersonationService — generate short-lived tokens for SaaS admin to
 * act as any tenant user for debugging purposes.
 *
 * Security model:
 *  - Issues a 15-minute access token ONLY — no refresh token
 *  - The token carries an 'impersonatedBy' claim for audit trail
 *  - Every impersonation is written to audit_logs immediately
 *  - The target user's real credentials are never exposed
 */
import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { User, UserRole, UserStatus } from '../users/entities/user.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import { ROLE_PERMISSIONS } from '../auth/interfaces/jwt-payload.interface';

/** 15 minutes in seconds */
const IMPERSONATION_TTL = 900;

@Injectable()
export class AdminImpersonationService {
  private readonly logger = new Logger(AdminImpersonationService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Generate a short-lived impersonation access token for the target user.
   *
   * @param adminUserId  The SaaS admin performing the impersonation
   * @param targetUserId The user to impersonate
   * @param reason       Audit trail reason (mandatory)
   * @returns            { accessToken, expiresIn, targetUser }
   */
  async impersonate(
    adminUserId: string,
    targetUserId: string,
    reason: string,
  ): Promise<{
    accessToken: string;
    expiresIn: number;
    expiresAt: string;
    targetUser: {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      role: string;
      tenantId: string;
    };
  }> {
    // Prevent self-impersonation
    if (adminUserId === targetUserId) {
      throw new ForbiddenException('Cannot impersonate yourself');
    }

    const target = await this.userRepo.findOne({ where: { id: targetUserId } });
    if (!target) {
      throw new NotFoundException(`User ${targetUserId} not found`);
    }

    if (target.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException(
        `Cannot impersonate user ${targetUserId}: account is ${target.status}`,
      );
    }

    // Prevent admins impersonating other saas_admin users
    if (target.role === UserRole.SAAS_ADMIN) {
      throw new ForbiddenException('Cannot impersonate another SaaS admin');
    }

    const permissions = ROLE_PERMISSIONS[target.role] ?? [];
    const expiresAt = new Date(Date.now() + IMPERSONATION_TTL * 1000);

    // Mint a short-lived access token with impersonation metadata
    const payload = {
      sub: target.id,
      tenantId: target.tenantId,
      role: target.role,
      permissions,
      impersonatedBy: adminUserId, // extra claim for audit trail
      impersonation: true,
    };

    const accessSecret = this.config.get<string>('jwt.accessSecret');
    const accessToken = this.jwtService.sign(payload, {
      secret: accessSecret,
      expiresIn: IMPERSONATION_TTL,
    });

    // Write immutable audit log entry
    await this.audit(
      target.tenantId,
      adminUserId,
      targetUserId,
      reason,
      expiresAt,
    );

    this.logger.warn(
      `IMPERSONATION: admin ${adminUserId} → user ${target.email} (${target.tenantId}) | reason: ${reason}`,
    );

    return {
      accessToken,
      expiresIn: IMPERSONATION_TTL,
      expiresAt: expiresAt.toISOString(),
      targetUser: {
        id: target.id,
        email: target.email,
        firstName: target.firstName,
        lastName: target.lastName,
        role: target.role,
        tenantId: target.tenantId,
      },
    };
  }

  private async audit(
    tenantId: string,
    adminUserId: string,
    targetUserId: string,
    reason: string,
    expiresAt: Date,
  ): Promise<void> {
    try {
      await this.auditRepo.save(
        this.auditRepo.create({
          tenantId,
          userId: adminUserId,
          action: 'admin.impersonate',
          resourceType: 'user',
          resourceId: targetUserId,
          newValues: {
            targetUserId,
            reason,
            expiresAt: expiresAt.toISOString(),
            ttlSeconds: IMPERSONATION_TTL,
          },
          metadata: {},
        }),
      );
    } catch (err) {
      // Never let audit failure block impersonation — but log loudly
      this.logger.error(
        `CRITICAL: Impersonation audit log failed for admin ${adminUserId}: ${String(err)}`,
      );
    }
  }
}
