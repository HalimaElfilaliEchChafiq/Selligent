/**
 * AdminTenantsService — SaaS admin tenant lifecycle management.
 *
 * All operations are global (not tenant-scoped). Writes an audit log entry
 * for every state-changing action. The adminUserId is threaded through
 * every mutation for attribution.
 */
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';

import { Tenant, TenantStatus } from '../tenants/entities/tenant.entity';
import { User, UserRole, UserStatus } from '../users/entities/user.entity';
import { AuditLog } from '../../common/entities/audit-log.entity';
import {
  CreateAdminTenantDto,
  UpdateAdminTenantDto,
  SuspendTenantDto,
  AdminTenantFilterDto,
} from './dto/admin-tenant.dto';

@Injectable()
export class AdminTenantsService {
  private readonly logger = new Logger(AdminTenantsService.name);

  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
    private readonly dataSource: DataSource,
  ) {}

  // ─── List ──────────────────────────────────────────────────────────────────

  async findAll(filter: AdminTenantFilterDto): Promise<{
    items: Tenant[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = filter.page ?? 1;
    const pageSize = Math.min(filter.pageSize ?? 20, 100);
    const sortBy = filter.sortBy ?? 'createdAt';
    const sortDir = filter.sortDir ?? 'DESC';

    const qb = this.tenantRepo.createQueryBuilder('t').withDeleted();

    if (filter.status) {
      qb.andWhere('t.status = :status', { status: filter.status });
    } else {
      qb.andWhere('t.deleted_at IS NULL');
    }

    if (filter.search) {
      qb.andWhere(
        '(t.name ILIKE :search OR t.slug ILIKE :search OR t.domain ILIKE :search)',
        { search: `%${filter.search}%` },
      );
    }

    const allowedSortColumns = ['createdAt', 'name', 'status', 'updatedAt'];
    const safeSort = allowedSortColumns.includes(sortBy) ? sortBy : 'createdAt';

    qb.orderBy(`t.${safeSort}`, sortDir)
      .skip((page - 1) * pageSize)
      .take(pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, pageSize };
  }

  // ─── Read ──────────────────────────────────────────────────────────────────

  async findOne(tenantId: string): Promise<{
    tenant: Tenant;
    userCount: number;
    adminEmail: string | null;
  }> {
    const tenant = await this.tenantRepo.findOne({
      where: { id: tenantId },
      withDeleted: true,
    });

    if (!tenant) {
      throw new NotFoundException({
        message: `Tenant ${tenantId} not found`,
        error: 'TENANT_NOT_FOUND',
      });
    }

    const userCount = await this.userRepo.count({ where: { tenantId } });
    const admin = await this.userRepo.findOne({
      where: { tenantId, role: UserRole.COMPANY_ADMIN },
      order: { createdAt: 'ASC' },
    });

    return { tenant, userCount, adminEmail: admin?.email ?? null };
  }

  // ─── Create ────────────────────────────────────────────────────────────────

  async create(
    dto: CreateAdminTenantDto,
    adminUserId: string,
  ): Promise<Tenant> {
    return this.dataSource.transaction(async (manager) => {
      let slug = dto.slug ?? this.toSlug(dto.name);
      const existing = await manager.findOne(Tenant, { where: { slug } });
      if (existing) {
        slug = `${slug}-${randomBytes(3).toString('hex')}`;
      }

      const tenant = manager.create(Tenant, {
        name: dto.name,
        slug,
        domain: dto.domain ?? null,
        planId: dto.planId ?? null,
        status: TenantStatus.ACTIVE,
        timezone: dto.timezone ?? 'UTC',
        settings: {},
      });
      const savedTenant = await manager.save(Tenant, tenant);

      const passwordHash = await bcrypt.hash(dto.adminPassword, 12);
      const user = manager.create(User, {
        tenantId: savedTenant.id,
        email: dto.adminEmail.toLowerCase().trim(),
        passwordHash,
        firstName: dto.adminFirstName ?? 'Admin',
        lastName: dto.adminLastName ?? 'User',
        role: UserRole.COMPANY_ADMIN,
        status: UserStatus.ACTIVE,
        mfaEnabled: false,
        failedLoginAttempts: 0,
        accountLockedUntil: null,
        lastLoginAt: null,
      });
      await manager.save(User, user);

      await manager.save(
        manager.create(AuditLog, {
          tenantId: savedTenant.id,
          userId: adminUserId,
          action: 'admin.tenant.create',
          resourceType: 'tenant',
          resourceId: savedTenant.id,
          newValues: { name: savedTenant.name, slug: savedTenant.slug },
          metadata: {},
        }),
      );

      this.logger.log(
        `Admin created tenant: ${savedTenant.slug} (by ${adminUserId})`,
      );
      return savedTenant;
    });
  }

  // ─── Update ────────────────────────────────────────────────────────────────

  async update(
    tenantId: string,
    dto: UpdateAdminTenantDto,
    adminUserId: string,
  ): Promise<Tenant> {
    const tenant = await this.findOneTenant(tenantId);

    if (dto.domain && dto.domain !== tenant.domain) {
      const conflict = await this.tenantRepo.findOne({
        where: { domain: dto.domain },
      });
      if (conflict && conflict.id !== tenantId) {
        throw new ConflictException({
          message: 'Domain already in use',
          error: 'DOMAIN_CONFLICT',
        });
      }
    }

    const oldValues = {
      name: tenant.name,
      domain: tenant.domain,
      planId: tenant.planId,
    };
    Object.assign(tenant, dto);
    const saved = await this.tenantRepo.save(tenant);

    await this.audit(
      tenantId,
      adminUserId,
      'admin.tenant.update',
      tenantId,
      oldValues,
      dto as unknown as Record<string, unknown>,
    );
    return saved;
  }

  // ─── Suspend ───────────────────────────────────────────────────────────────

  async suspend(
    tenantId: string,
    dto: SuspendTenantDto,
    adminUserId: string,
  ): Promise<Tenant> {
    const tenant = await this.findOneTenant(tenantId);
    const oldStatus = tenant.status;

    tenant.status = TenantStatus.SUSPENDED;
    const saved = await this.tenantRepo.save(tenant);

    await this.audit(
      tenantId,
      adminUserId,
      'admin.tenant.suspend',
      tenantId,
      { status: oldStatus },
      {
        status: TenantStatus.SUSPENDED,
        reason: dto.reason,
        suspendedUntil: dto.suspendedUntil,
      },
    );

    this.logger.warn(
      `Tenant ${tenantId} suspended by admin ${adminUserId}: ${dto.reason}`,
    );
    return saved;
  }

  // ─── Reactivate ────────────────────────────────────────────────────────────

  async reactivate(tenantId: string, adminUserId: string): Promise<Tenant> {
    const tenant = await this.findOneTenant(tenantId);
    const oldStatus = tenant.status;

    tenant.status = TenantStatus.ACTIVE;
    const saved = await this.tenantRepo.save(tenant);

    await this.audit(
      tenantId,
      adminUserId,
      'admin.tenant.reactivate',
      tenantId,
      { status: oldStatus },
      { status: TenantStatus.ACTIVE },
    );
    return saved;
  }

  // ─── Soft Delete ───────────────────────────────────────────────────────────

  async softDelete(tenantId: string, adminUserId: string): Promise<void> {
    await this.findOneTenant(tenantId);
    await this.tenantRepo.softDelete(tenantId);
    await this.audit(
      tenantId,
      adminUserId,
      'admin.tenant.delete',
      tenantId,
      { deleted: false },
      { deleted: true, deletedAt: new Date() },
    );
    this.logger.warn(`Tenant ${tenantId} soft-deleted by admin ${adminUserId}`);
  }

  // ─── Hard Delete (purge) ───────────────────────────────────────────────────

  async purge(tenantId: string, adminUserId: string): Promise<void> {
    const tenant = await this.tenantRepo.findOne({
      where: { id: tenantId },
      withDeleted: true,
    });
    if (!tenant) throw new NotFoundException(`Tenant ${tenantId} not found`);

    // Write audit log BEFORE deletion so the record survives the cascade
    await this.auditRepo.save(
      this.auditRepo.create({
        tenantId: null,
        userId: adminUserId,
        action: 'admin.tenant.purge',
        resourceType: 'tenant',
        resourceId: tenantId,
        oldValues: { name: tenant.name, slug: tenant.slug },
        metadata: {},
      }),
    );

    await this.dataSource.query(`DELETE FROM tenants WHERE id = $1`, [
      tenantId,
    ]);
    this.logger.warn(
      `Tenant ${tenantId} (${tenant.slug}) HARD DELETED by admin ${adminUserId}`,
    );
  }

  // ─── Private helpers ───────────────────────────────────────────────────────

  private async findOneTenant(tenantId: string): Promise<Tenant> {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException({
        message: `Tenant ${tenantId} not found`,
        error: 'TENANT_NOT_FOUND',
      });
    }
    return tenant;
  }

  private async audit(
    tenantId: string | null,
    userId: string,
    action: string,
    resourceId: string,
    oldValues?: Record<string, unknown>,
    newValues?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.auditRepo.save(
        this.auditRepo.create({
          tenantId,
          userId,
          action,
          resourceType: 'tenant',
          resourceId,
          oldValues,
          newValues,
          metadata: {},
        }),
      );
    } catch (err) {
      this.logger.error(
        `Failed to write audit log for ${action}: ${String(err)}`,
      );
    }
  }

  private toSlug(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 63);
  }
}
