import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { AdminStatsService } from './admin-stats.service';
import { AdminPlansService } from './admin-plans.service';
import {
  CreatePlanDto,
  UpdatePlanDto,
  UpdatePlanFeaturesDto,
  UpdatePlanLimitsDto,
} from './dto/admin-plan.dto';

interface AdminRequest extends Request {
  user: { sub: string; role: string };
}

// ─── Stats Controller ────────────────────────────────────────────────────────

@ApiTags('Admin — Statistics')
@ApiBearerAuth('accessToken')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('admin:access')
@Controller('admin/stats')
export class AdminStatsController {
  constructor(private readonly statsService: AdminStatsService) {}

  @Get()
  @Permissions('admin:read')
  @ApiOperation({
    summary: 'Global platform statistics (tenants, users, revenue, churn)',
  })
  async getGlobalStats() {
    return this.statsService.getGlobalStats();
  }

  @Get('revenue')
  @Permissions('admin:read')
  @ApiOperation({
    summary: 'Revenue breakdown by plan and by month (last 12 months)',
  })
  async getRevenue() {
    return this.statsService.getRevenueBreakdown();
  }

  @Get('tenants')
  @Permissions('admin:read')
  @ApiOperation({ summary: 'Tenant growth over time (last 12 months)' })
  async getTenantGrowth() {
    return this.statsService.getTenantGrowth();
  }
}

// ─── Plans Controller ────────────────────────────────────────────────────────

@ApiTags('Admin — Plans')
@ApiBearerAuth('accessToken')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('admin:access')
@Controller('admin/plans')
export class AdminPlansController {
  constructor(private readonly plansService: AdminPlansService) {}

  @Get()
  @Permissions('admin:read')
  @ApiOperation({ summary: 'List all plans (including hidden and deprecated)' })
  async findAll() {
    return this.plansService.findAll();
  }

  @Post()
  @Permissions('admin:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new plan' })
  async create(@Body() dto: CreatePlanDto, @Request() req: AdminRequest) {
    return this.plansService.create(dto, req.user.sub);
  }

  @Get(':id')
  @Permissions('admin:read')
  @ApiOperation({ summary: 'Get plan detail' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.plansService.findOne(id);
  }

  @Put(':id')
  @Permissions('admin:write')
  @ApiOperation({ summary: 'Replace plan fields' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlanDto,
    @Request() req: AdminRequest,
  ) {
    return this.plansService.update(id, dto, req.user.sub);
  }

  @Patch(':id/features')
  @Permissions('admin:write')
  @ApiOperation({ summary: 'Deep-merge plan feature flags' })
  async updateFeatures(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlanFeaturesDto,
    @Request() req: AdminRequest,
  ) {
    return this.plansService.updateFeatures(id, dto, req.user.sub);
  }

  @Patch(':id/limits')
  @Permissions('admin:write')
  @ApiOperation({ summary: 'Deep-merge plan usage limits' })
  async updateLimits(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlanLimitsDto,
    @Request() req: AdminRequest,
  ) {
    return this.plansService.updateLimits(id, dto, req.user.sub);
  }

  @Post(':id/deprecate')
  @Permissions('admin:write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mark a plan as deprecated (existing tenants grandfathered)',
  })
  async deprecate(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AdminRequest,
  ) {
    return this.plansService.deprecate(id, req.user.sub);
  }

  @Get(':id/tenants')
  @Permissions('admin:read')
  @ApiOperation({ summary: 'List tenants currently on this plan' })
  async getTenantsByPlan(@Param('id', ParseUUIDPipe) id: string) {
    return this.plansService.getTenantsByPlan(id);
  }
}
