/**
 * TenantsService — tenant lifecycle and settings management.
 *
 * Provides CRUD operations, settings updates, suspension, soft-delete,
 * and usage metrics for the current authenticated tenant.
 *
 * The tenantId for all operations is sourced from the CLS context
 * (set by TenantResolverMiddleware) and validated against the JWT.
 */
import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, MoreThan } from 'typeorm';
import { ClsService } from 'nestjs-cls';

import { Tenant, TenantStatus } from './entities/tenant.entity';
import type { TenantSettings } from './entities/tenant-settings.interface';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { UpdateTenantSettingsDto } from './dto/update-tenant-settings.dto';

/** Shape returned by getUsage(). */
export interface TenantUsageMetrics {
  userCount: number;
  activeSessionCount: number;
  auditEventCount: number;
  /** Placeholder — populated when conversations module is implemented. */
  conversationCount: number | null;
  /** Placeholder — populated when knowledge-base module is implemented. */
  documentCount: number | null;
}

@Injectable()
export class TenantsService {
  private readonly logger = new Logger(TenantsService.name);

  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepository: Repository<Tenant>,
    private readonly dataSource: DataSource,
    private readonly cls: ClsService,
  ) {}

  // ─────────────────────────────────────────────────────────────────────────────
  // Lookups
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Find a tenant by UUID.
   *
   * @param id  Tenant UUID
   * @throws NotFoundException if no active tenant with that ID exists
   */
  async findById(id: string): Promise<Tenant> {
    const tenant = await this.tenantRepository.findOne({ where: { id } });
    if (!tenant) {
      throw new NotFoundException({
        message: `Tenant ${id} not found`,
        error: 'TENANT_NOT_FOUND',
      });
    }
    return tenant;
  }

  /**
   * Find a tenant by its URL slug.
   *
   * @param slug  Tenant slug (e.g. "acme-corp")
   */
  async findBySlug(slug: string): Promise<Tenant | null> {
    return this.tenantRepository.findOne({ where: { slug } });
  }

  /**
   * Find a tenant by its custom domain.
   *
   * @param domain  Custom domain (e.g. "app.acme.com")
   */
  async findByDomain(domain: string): Promise<Tenant | null> {
    return this.tenantRepository.findOne({ where: { domain } });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Mutations
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Update a tenant's basic profile (name, domain, logo, timezone, etc.).
   *
   * Domain changes are checked for uniqueness before persisting.
   *
   * @param id   Tenant UUID
   * @param dto  Partial update payload
   * @returns    Updated Tenant entity
   * @throws ConflictException if the domain is already taken by another tenant
   */
  async update(id: string, dto: UpdateTenantDto): Promise<Tenant> {
    const tenant = await this.findById(id);

    // Check domain uniqueness if a new domain is being set
    if (dto.domain && dto.domain !== tenant.domain) {
      const domainOwner = await this.tenantRepository.findOne({
        where: { domain: dto.domain },
      });
      if (domainOwner && domainOwner.id !== id) {
        throw new ConflictException({
          message: 'This domain is already in use by another tenant',
          error: 'DOMAIN_ALREADY_TAKEN',
        });
      }
    }

    // Apply partial updates
    Object.assign(tenant, dto);
    const updated = await this.tenantRepository.save(tenant);

    this.logger.log(`Tenant ${id} updated`);
    return updated;
  }

  /**
   * Deep-merge a partial settings object into the tenant's JSONB settings column.
   *
   * Uses a recursive merge so callers only need to supply changed leaf values.
   * Existing keys not present in `settings` are preserved.
   *
   * @param id        Tenant UUID
   * @param settings  Partial settings patch
   * @returns         Updated Tenant entity
   */
  async updateSettings(
    id: string,
    settings: UpdateTenantSettingsDto,
  ): Promise<Tenant> {
    const tenant = await this.findById(id);

    tenant.settings = this.deepMerge(
      tenant.settings as Record<string, unknown>,
      settings as Record<string, unknown>,
    ) as TenantSettings;

    const updated = await this.tenantRepository.save(tenant);
    this.logger.log(`Tenant ${id} settings updated`);
    return updated;
  }

  /**
   * Suspend a tenant — sets status to SUSPENDED.
   *
   * Suspended tenants can still log in (JWT is not invalidated) but can be
   * blocked at the guard layer by checking `tenant.status`.
   *
   * @param id  Tenant UUID
   */
  async suspend(id: string): Promise<Tenant> {
    const tenant = await this.findById(id);

    if (tenant.status === TenantStatus.SUSPENDED) {
      return tenant; // Idempotent
    }

    tenant.status = TenantStatus.SUSPENDED;
    const updated = await this.tenantRepository.save(tenant);
    this.logger.warn(`Tenant ${id} suspended`);
    return updated;
  }

  /**
   * Soft-delete a tenant.
   *
   * Sets `deleted_at` via TypeORM's soft-delete mechanism. The row remains
   * in the database for audit purposes and can be restored.
   *
   * @param id  Tenant UUID
   */
  async delete(id: string): Promise<void> {
    await this.findById(id); // Ensure it exists first
    await this.tenantRepository.softDelete(id);
    this.logger.warn(`Tenant ${id} soft-deleted`);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Usage metrics
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Return aggregated usage metrics for a tenant.
   *
   * Queries the relevant tables directly via raw SQL COUNT for performance.
   * Conversation and document counts return `null` until those modules are implemented.
   *
   * @param id  Tenant UUID
   * @returns   TenantUsageMetrics snapshot
   */
  async getUsage(id: string): Promise<TenantUsageMetrics> {
    await this.findById(id); // Validate tenant exists

    const [userCountResult, activeSessionResult, auditEventResult] =
      await Promise.all([
        // Active users count
        this.dataSource.query<[{ count: string }]>(
          `SELECT COUNT(*) AS count FROM users
           WHERE tenant_id = $1 AND deleted_at IS NULL AND status != 'deactivated'`,
          [id],
        ),

        // Active (non-revoked, non-expired) refresh token count = active sessions
        this.dataSource.query<[{ count: string }]>(
          `SELECT COUNT(*) AS count FROM refresh_tokens
           WHERE tenant_id = $1 AND is_revoked = false AND expires_at > NOW()`,
          [id],
        ),

        // Total audit events
        this.dataSource.query<[{ count: string }]>(
          `SELECT COUNT(*) AS count FROM audit_logs WHERE tenant_id = $1`,
          [id],
        ),
      ]);

    return {
      userCount: parseInt(userCountResult[0]?.count ?? '0', 10),
      activeSessionCount: parseInt(activeSessionResult[0]?.count ?? '0', 10),
      auditEventCount: parseInt(auditEventResult[0]?.count ?? '0', 10),
      conversationCount: null, // TODO: implement when ConversationsModule is ready
      documentCount: null, // TODO: implement when KnowledgeBaseModule is ready
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Private helpers
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Recursively deep-merge a source object into a target object.
   * Arrays are replaced (not concatenated) — matching Postgres JSONB merge semantics.
   */
  private deepMerge(
    target: Record<string, unknown>,
    source: Record<string, unknown>,
  ): Record<string, unknown> {
    const result = { ...target };

    for (const key of Object.keys(source)) {
      const sourceVal = source[key];
      const targetVal = result[key];

      if (
        sourceVal !== null &&
        typeof sourceVal === 'object' &&
        !Array.isArray(sourceVal) &&
        targetVal !== null &&
        typeof targetVal === 'object' &&
        !Array.isArray(targetVal)
      ) {
        result[key] = this.deepMerge(
          targetVal as Record<string, unknown>,
          sourceVal as Record<string, unknown>,
        );
      } else if (sourceVal !== undefined) {
        result[key] = sourceVal;
      }
    }

    return result;
  }
}
