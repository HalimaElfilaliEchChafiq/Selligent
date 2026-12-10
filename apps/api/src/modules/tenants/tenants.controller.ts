/**
 * TenantsController — HTTP layer for tenant self-management.
 *
 * All routes are scoped to the current tenant (derived from the authenticated
 * user's JWT). Tenants can only read and update their own record.
 *
 * Route prefix: /api/v1/tenants
 *
 * Endpoints:
 *  GET   /tenants/current          — Get current tenant profile
 *  PATCH /tenants/current          — Update tenant name/domain/logo/timezone
 *  PATCH /tenants/current/settings — Partial update of JSONB settings
 *  GET   /tenants/current/usage    — Get usage metrics
 */
import {
  Controller,
  Get,
  Patch,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';

import { TenantsService, TenantUsageMetrics } from './tenants.service';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { UpdateTenantSettingsDto } from './dto/update-tenant-settings.dto';
import { Tenant } from './entities/tenant.entity';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';

@ApiTags('Tenants')
@ApiBearerAuth('accessToken')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  // ─────────────────────────────────────────────────────────────────────────────
  // GET /tenants/current
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Return the current tenant's full profile.
   *
   * The tenant UUID is extracted from the authenticated user's JWT payload
   * via the @CurrentTenant() decorator (reads req.tenantId set by
   * TenantResolverMiddleware).
   */
  @Get('current')
  // Any member of the company may read its profile (name, currency, timezone…)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get current tenant profile',
    description:
      "Returns the full tenant record for the authenticated user's company.",
  })
  @ApiResponse({ status: 200, description: 'Tenant profile returned' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({
    status: 403,
    description: 'Insufficient permissions (requires settings:read)',
  })
  async getCurrent(@CurrentTenant() tenantId: string): Promise<Tenant> {
    return this.tenantsService.findById(tenantId);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // PATCH /tenants/current
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Update the current tenant's basic profile.
   *
   * Updatable fields: name, domain, logoUrl, timezone, defaultLanguage,
   * defaultCurrency. All fields are optional — only supplied fields change.
   */
  @Patch('current')
  @Permissions('settings:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update current tenant profile',
    description:
      "Partially updates the tenant's name, domain, logo URL, timezone, or currency. " +
      'Domain changes are checked for uniqueness.',
  })
  @ApiResponse({ status: 200, description: 'Tenant updated successfully' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({
    status: 403,
    description: 'Insufficient permissions (requires settings:write)',
  })
  @ApiResponse({
    status: 409,
    description: 'Domain already in use by another tenant',
  })
  async updateCurrent(
    @CurrentTenant() tenantId: string,
    @Body() dto: UpdateTenantDto,
  ): Promise<Tenant> {
    return this.tenantsService.update(tenantId, dto);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // PATCH /tenants/current/settings
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Deep-merge a partial settings patch into the tenant's JSONB settings column.
   *
   * Only the keys present in the request body are updated; all other settings
   * are preserved. Nested objects (branding, security, etc.) are merged recursively.
   */
  @Patch('current/settings')
  @Permissions('settings:manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update current tenant settings',
    description:
      "Partially updates the tenant's JSONB settings. Supplied keys are deep-merged " +
      'with existing values — omitted keys are untouched.',
  })
  @ApiResponse({ status: 200, description: 'Settings updated successfully' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({
    status: 403,
    description: 'Insufficient permissions (requires settings:write)',
  })
  async updateSettings(
    @CurrentTenant() tenantId: string,
    @Body() dto: UpdateTenantSettingsDto,
  ): Promise<Tenant> {
    return this.tenantsService.updateSettings(tenantId, dto);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // GET /tenants/current/usage
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Return aggregated usage metrics for the current tenant.
   *
   * Includes: active user count, active session count (non-expired refresh
   * tokens), and total audit event count. Conversation and document counts
   * return null until those modules are implemented.
   */
  @Get('current/usage')
  @Permissions('settings:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get current tenant usage metrics',
    description:
      'Returns user count, active session count, and audit event count. ' +
      'Conversation and document counts are null until those modules are live.',
  })
  @ApiResponse({ status: 200, description: 'Usage metrics returned' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({
    status: 403,
    description: 'Insufficient permissions (requires settings:read)',
  })
  async getUsage(
    @CurrentTenant() tenantId: string,
  ): Promise<TenantUsageMetrics> {
    return this.tenantsService.getUsage(tenantId);
  }
}
