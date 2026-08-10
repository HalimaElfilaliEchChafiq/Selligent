import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { AdminMonitoringService } from './admin-monitoring.service';
import { AdminSubscriptionsService } from './admin-subscriptions.service';
import { AdminImpersonationService } from './admin-impersonation.service';
import { AdminSupportService } from './admin-support.service';
import {
  OverridePlanDto,
  ApplyCreditDto,
  ImpersonateDto,
  AdminSupportFilterDto,
} from './dto/admin-subscription.dto';

interface AdminRequest extends Request {
  user: { sub: string; role: string };
}

// ─── Monitoring Controller ────────────────────────────────────────────────────

@ApiTags('Admin — Monitoring')
@ApiBearerAuth('accessToken')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('admin:access')
@Controller('admin/monitoring')
export class AdminMonitoringController {
  constructor(private readonly monitoringService: AdminMonitoringService) {}

  @Get('health')
  @Permissions('admin:read')
  @ApiOperation({ summary: 'System health: DB, Redis, queue depths' })
  async getHealth() {
    return this.monitoringService.getSystemHealth();
  }

  @Get('queues')
  @Permissions('admin:read')
  @ApiOperation({
    summary: 'Per-queue job counts (waiting, active, failed, delayed)',
  })
  async getQueues() {
    return this.monitoringService.getQueueStats();
  }

  @Get('errors')
  @Permissions('admin:read')
  @ApiOperation({ summary: 'Error rate summary from audit logs' })
  @ApiQuery({
    name: 'hours',
    required: false,
    type: Number,
    description: 'Look-back window in hours (default 24)',
  })
  async getErrors(@Query('hours') hours?: string) {
    return this.monitoringService.getErrorRates(
      hours ? parseInt(hours, 10) : 24,
    );
  }
}

// ─── Impersonation Controller ─────────────────────────────────────────────────

@ApiTags('Admin — Impersonation')
@ApiBearerAuth('accessToken')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('admin:access')
@Controller('admin/impersonate')
export class AdminImpersonationController {
  constructor(
    private readonly impersonationService: AdminImpersonationService,
  ) {}

  @Post()
  @Permissions('admin:write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Start an impersonation session as a tenant user',
    description:
      'Returns a 15-minute access token. No refresh token is issued. ' +
      'The session automatically expires. All impersonations are audit-logged.',
  })
  async impersonate(@Body() dto: ImpersonateDto, @Request() req: AdminRequest) {
    return this.impersonationService.impersonate(
      req.user.sub,
      dto.targetUserId,
      dto.reason,
    );
  }
}

// ─── Subscriptions Controller ────────────────────────────────────────────────

@ApiTags('Admin — Subscriptions')
@ApiBearerAuth('accessToken')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('admin:access')
@Controller('admin/subscriptions')
export class AdminSubscriptionsController {
  constructor(
    private readonly subscriptionsService: AdminSubscriptionsService,
  ) {}

  @Post(':tenantId/override-plan')
  @Permissions('admin:write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Override a tenant plan directly (bypasses Stripe)',
  })
  async overridePlan(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: OverridePlanDto,
    @Request() req: AdminRequest,
  ) {
    return this.subscriptionsService.overridePlan(tenantId, dto, req.user.sub);
  }

  @Post(':tenantId/apply-credit')
  @Permissions('admin:write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Apply a credit or debit to a tenant Stripe balance',
  })
  async applyCredit(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: ApplyCreditDto,
    @Request() req: AdminRequest,
  ) {
    return this.subscriptionsService.applyCredit(tenantId, dto, req.user.sub);
  }

  @Post(':tenantId/cancel')
  @Permissions('admin:write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel a subscription immediately (not at period end)',
  })
  async cancelImmediately(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body('reason') reason: string,
    @Request() req: AdminRequest,
  ) {
    return this.subscriptionsService.cancelImmediately(
      tenantId,
      reason,
      req.user.sub,
    );
  }
}

// ─── Support Controller ───────────────────────────────────────────────────────

@ApiTags('Admin — Support')
@ApiBearerAuth('accessToken')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('admin:access')
@Controller('admin/support')
export class AdminSupportController {
  constructor(private readonly supportService: AdminSupportService) {}

  @Get('tenants/:id/audit-log')
  @Permissions('admin:read')
  @ApiOperation({ summary: 'Paginated audit log for a tenant' })
  async getAuditLog(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() filter: AdminSupportFilterDto,
  ) {
    return this.supportService.getTenantAuditLog(id, filter);
  }

  @Get('tenants/:id/conversations')
  @Permissions('admin:read')
  @ApiOperation({ summary: 'Recent conversations for a tenant (support view)' })
  async getConversations(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() filter: AdminSupportFilterDto,
  ) {
    return this.supportService.getTenantConversations(id, filter);
  }

  @Get('tenants/:id/settings')
  @Permissions('admin:read')
  @ApiOperation({
    summary: 'Full tenant settings + plan + subscription snapshot',
  })
  async getSettings(@Param('id', ParseUUIDPipe) id: string) {
    return this.supportService.getTenantSettings(id);
  }

  @Get('tenants/:id/users')
  @Permissions('admin:read')
  @ApiOperation({ summary: 'All users in a tenant' })
  async getUsers(@Param('id', ParseUUIDPipe) id: string) {
    return this.supportService.getTenantUsers(id);
  }

  @Post('tenants/:tenantId/users/:userId/reset-password')
  @Permissions('admin:write')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Generate a 24-hour password reset token for a user',
  })
  async resetPassword(
    @Param('tenantId', ParseUUIDPipe) _tenantId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Request() req: AdminRequest,
  ) {
    return this.supportService.resetUserPassword(userId, req.user.sub);
  }
}
