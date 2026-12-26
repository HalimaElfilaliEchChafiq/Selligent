/**
 * AdminSupportService — read-only support views into tenant data.
 *
 * Provides SaaS admin with visibility into tenant logs, conversations,
 * settings, users, and tools to trigger password resets.
 * All operations are read-only except resetUserPassword.
 */
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomBytes } from 'crypto';

import { Tenant } from '../tenants/entities/tenant.entity';
import { User } from '../users/entities/user.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import { AdminSupportFilterDto } from './dto/admin-subscription.dto';

@Injectable()
export class AdminSupportService {
  private readonly logger = new Logger(AdminSupportService.name);

  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Paginated audit log for a specific tenant.
   */
  async getTenantAuditLog(
    tenantId: string,
    filter: AdminSupportFilterDto,
  ): Promise<{
    items: AuditLog[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    await this.assertTenantExists(tenantId);

    const page = filter.page ?? 1;
    const pageSize = Math.min(filter.pageSize ?? 50, 200);

    const qb = this.auditRepo
      .createQueryBuilder('al')
      .where('al.tenant_id = :tenantId', { tenantId })
      .orderBy('al.created_at', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (filter.action) {
      qb.andWhere('al.action ILIKE :action', { action: `%${filter.action}%` });
    }
    if (filter.from) {
      qb.andWhere('al.created_at >= :from', { from: filter.from });
    }
    if (filter.to) {
      qb.andWhere('al.created_at <= :to', { to: filter.to });
    }

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, pageSize };
  }

  /**
   * Recent conversations for a tenant (support view).
   */
  async getTenantConversations(
    tenantId: string,
    filter: AdminSupportFilterDto,
  ): Promise<{ items: unknown[]; total: number }> {
    await this.assertTenantExists(tenantId);

    const page = filter.page ?? 1;
    const pageSize = Math.min(filter.pageSize ?? 20, 100);
    const offset = (page - 1) * pageSize;

    try {
      const [items, countRows] = await Promise.all([
        this.dataSource.query<unknown[]>(
          `SELECT id, status, channel, created_at, updated_at, metadata
           FROM conversations
           WHERE tenant_id = $1
           ORDER BY created_at DESC
           LIMIT $2 OFFSET $3`,
          [tenantId, pageSize, offset],
        ),
        this.dataSource.query<[{ count: string }]>(
          `SELECT COUNT(*) AS count FROM conversations WHERE tenant_id = $1`,
          [tenantId],
        ),
      ]);
      return { items, total: parseInt(countRows[0].count, 10) };
    } catch {
      return { items: [], total: 0 }; // conversations table may not exist yet
    }
  }

  /**
   * Full settings + plan + subscription snapshot for support view.
   */
  async getTenantSettings(tenantId: string): Promise<{
    tenant: Tenant;
    plan: unknown;
    subscription: unknown;
    usageSummary: unknown;
  }> {
    await this.assertTenantExists(tenantId);

    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException(`Tenant ${tenantId} not found`);

    const [plan, subscription, usageSummary] = await Promise.all([
      tenant.planId
        ? this.dataSource
            .query<unknown[]>(`SELECT * FROM plans WHERE id = $1`, [
              tenant.planId,
            ])
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      this.dataSource
        .query<unknown[]>(
          `SELECT * FROM subscriptions WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 1`,
          [tenantId],
        )
        .then((r) => r[0] ?? null),
      this.dataSource
        .query<unknown[]>(
          `SELECT date, conversations, ai_tokens, storage_bytes, users, emails_sent
           FROM usage_records WHERE tenant_id = $1
           ORDER BY date DESC LIMIT 30`,
          [tenantId],
        )
        .catch(() => []),
    ]);

    return { tenant, plan, subscription, usageSummary };
  }

  /**
   * All users within a tenant with their status and last login.
   */
  async getTenantUsers(tenantId: string): Promise<{
    items: Omit<User, 'passwordHash' | 'mfaSecret'>[];
    total: number;
  }> {
    await this.assertTenantExists(tenantId);

    const [users, total] = await this.userRepo.findAndCount({
      where: { tenantId },
      order: { createdAt: 'DESC' },
      select: [
        'id',
        'email',
        'firstName',
        'lastName',
        'role',
        'status',
        'avatarUrl',
        'phone',
        'mfaEnabled',
        'lastLoginAt',
        'failedLoginAttempts',
        'accountLockedUntil',
        'createdAt',
        'updatedAt',
      ],
    });

    return {
      items: users as Omit<User, 'passwordHash' | 'mfaSecret'>[],
      total,
    };
  }

  /**
   * Generate a one-time password reset token for a user.
   * The token is stored in the audit log and should be delivered out-of-band.
   * A real implementation would email this; here we return it to the admin.
   */
  async resetUserPassword(
    userId: string,
    adminUserId: string,
  ): Promise<{ resetToken: string; expiresAt: string }> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException(`User ${userId} not found`);

    const resetToken = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

    // Store the raw token in audit log metadata (admin will relay it out-of-band)
    await this.auditRepo.save(
      this.auditRepo.create({
        tenantId: user.tenantId,
        userId: adminUserId,
        action: 'admin.support.reset_password',
        resourceType: 'user',
        resourceId: userId,
        newValues: {
          targetEmail: user.email,
          resetTokenPreview: `${resetToken.slice(0, 8)}...`,
          expiresAt: expiresAt.toISOString(),
        },
        metadata: {},
      }),
    );

    this.logger.warn(
      `Admin ${adminUserId} generated password reset token for user ${user.email} (${userId})`,
    );

    // TODO: integrate with EmailService to send the reset link automatically
    return { resetToken, expiresAt: expiresAt.toISOString() };
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private async assertTenantExists(tenantId: string): Promise<void> {
    const exists = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!exists) throw new NotFoundException(`Tenant ${tenantId} not found`);
  }
}
