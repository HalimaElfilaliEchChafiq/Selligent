/**
 * AdminTenantsController — SaaS admin tenant management endpoints.
 * Base: /api/v1/admin/tenants
 * All routes require saas_admin role (admin:access permission).
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { AdminTenantsService } from './admin-tenants.service';
import {
  AdminTenantFilterDto,
  CreateAdminTenantDto,
  SuspendTenantDto,
  UpdateAdminTenantDto,
} from './dto/admin-tenant.dto';

interface AdminRequest extends Request {
  user: { sub: string; role: string; permissions: string[] };
}

@ApiTags('Admin — Tenants')
@ApiBearerAuth('accessToken')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('admin:access')
@Controller('admin/tenants')
export class AdminTenantsController {
  constructor(private readonly tenantsService: AdminTenantsService) {}

  @Get()
  @Permissions('admin:read')
  @ApiOperation({ summary: 'List all tenants (paginated, filterable)' })
  async findAll(@Query() filter: AdminTenantFilterDto) {
    return this.tenantsService.findAll(filter);
  }

  @Get(':id')
  @Permissions('admin:read')
  @ApiOperation({ summary: 'Get full tenant profile with user count' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.tenantsService.findOne(id);
  }

  @Post()
  @Permissions('admin:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new tenant with its first admin user' })
  async create(
    @Body() dto: CreateAdminTenantDto,
    @Request() req: AdminRequest,
  ) {
    return this.tenantsService.create(dto, req.user.sub);
  }

  @Patch(':id')
  @Permissions('admin:write')
  @ApiOperation({ summary: 'Update tenant name, domain, plan, or settings' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAdminTenantDto,
    @Request() req: AdminRequest,
  ) {
    return this.tenantsService.update(id, dto, req.user.sub);
  }

  @Post(':id/suspend')
  @Permissions('admin:write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Suspend a tenant (blocks all logins for their users)',
  })
  async suspend(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspendTenantDto,
    @Request() req: AdminRequest,
  ) {
    return this.tenantsService.suspend(id, dto, req.user.sub);
  }

  @Post(':id/reactivate')
  @Permissions('admin:write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reactivate a suspended tenant' })
  async reactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AdminRequest,
  ) {
    return this.tenantsService.reactivate(id, req.user.sub);
  }

  @Delete(':id')
  @Permissions('admin:write')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete a tenant (recoverable)' })
  async softDelete(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AdminRequest,
  ) {
    await this.tenantsService.softDelete(id, req.user.sub);
  }

  @Delete(':id/purge')
  @Permissions('admin:write')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Hard-delete a tenant and ALL its data (irreversible)',
    description: 'Requires header X-Confirm-Purge: confirmed',
  })
  async purge(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('x-confirm-purge') confirm: string,
    @Request() req: AdminRequest,
  ) {
    if (confirm !== 'confirmed') {
      throw new Error(
        'Missing or invalid X-Confirm-Purge header. Send "confirmed" to proceed.',
      );
    }
    await this.tenantsService.purge(id, req.user.sub);
  }
}
