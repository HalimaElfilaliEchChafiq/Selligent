/**
 * NotificationsController — HTTP layer for in-app notification management.
 *
 * Route prefix: /api/v1/notifications (configured via global prefix in main.ts)
 *
 * Guards (applied globally via APP_GUARD):
 *  - JwtAuthGuard:      All routes require a valid JWT
 *  - PermissionsGuard:  Routes with @Permissions() enforce role-based access
 *
 * Endpoints:
 *  GET    /notifications                 — List in-app notifications (paginated)
 *  GET    /notifications/unread-count    — Get unread count
 *  GET    /notifications/:id            — Get single notification
 *  PATCH  /notifications/:id/read       — Mark single as read
 *  PATCH  /notifications/read-all       — Mark all as read
 *  GET    /notifications/preferences    — Get user's notification preferences
 *  PUT    /notifications/preferences    — Update user's notification preferences
 */
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { NotificationsService } from './notifications.service';
import { NotificationPreferencesService } from './notification-preferences.service';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';

import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { NotificationsGateway } from './notifications.gateway';

@ApiTags('Notifications')
@Controller('notifications')
@ApiBearerAuth('accessToken')
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly preferencesService: NotificationPreferencesService,
    private readonly gateway: NotificationsGateway,
  ) {}

  // ─────────────────────────────────────────────────────────────────────────────
  // GET /notifications — List in-app notifications (paginated)
  // ─────────────────────────────────────────────────────────────────────────────

  @Get()
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List notifications',
    description:
      'Returns a paginated list of in-app notifications for the current user. Supports type, status, and read-state filters.',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated notification list returned',
  })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  async findAll(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: { id: string },
    @Query() query: ListNotificationsQueryDto,
  ) {
    return this.notificationsService.findAll(tenantId, user.id, query);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // GET /notifications/unread-count — Get unread count
  // ─────────────────────────────────────────────────────────────────────────────

  @Get('unread-count')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get unread notification count',
    description:
      'Returns the number of unread in-app notifications for the current user.',
  })
  @ApiResponse({ status: 200, description: 'Unread count returned' })
  async getUnreadCount(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: { id: string },
  ) {
    const count = await this.notificationsService.getUnreadCount(
      tenantId,
      user.id,
    );
    return { count };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // GET /notifications/preferences — Get user's notification preferences
  // ─────────────────────────────────────────────────────────────────────────────

  @Get('preferences')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get notification preferences',
    description:
      'Returns the notification preferences for the current user. Creates defaults if none exist.',
  })
  @ApiResponse({
    status: 200,
    description: 'Notification preferences returned',
  })
  async getPreferences(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.preferencesService.getPreferences(tenantId, user.id);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // PUT /notifications/preferences — Update user's notification preferences
  // ─────────────────────────────────────────────────────────────────────────────

  @Put('preferences')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update notification preferences',
    description:
      'Bulk update per-type channel preferences for the current user.',
  })
  @ApiResponse({ status: 200, description: 'Preferences updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  async updatePreferences(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: UpdatePreferencesDto,
  ) {
    return this.preferencesService.upsertPreferences(
      tenantId,
      user.id,
      dto.preferences,
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // PATCH /notifications/read-all — Mark all as read
  // ─────────────────────────────────────────────────────────────────────────────

  @Patch('read-all')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mark all notifications as read',
    description:
      'Marks all unread in-app notifications as read for the current user.',
  })
  @ApiResponse({ status: 200, description: 'All notifications marked as read' })
  async markAllAsRead(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: { id: string },
  ) {
    const affected = await this.notificationsService.markAllAsRead(
      tenantId,
      user.id,
    );

    // Push updated unread count via WebSocket
    this.gateway.emitUnreadCount(user.id, 0);

    return { affected };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // GET /notifications/:id — Get single notification
  // ─────────────────────────────────────────────────────────────────────────────

  @Get(':id')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get notification by ID',
    description: 'Returns a single notification by its UUID.',
  })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Notification returned' })
  @ApiResponse({ status: 404, description: 'Notification not found' })
  async findById(
    @CurrentTenant() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.notificationsService.findById(tenantId, id);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // PATCH /notifications/:id/read — Mark single as read
  // ─────────────────────────────────────────────────────────────────────────────

  @Patch(':id/read')
  @Permissions('notification:read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mark notification as read',
    description: 'Sets the read timestamp on a single notification.',
  })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Notification marked as read' })
  @ApiResponse({ status: 404, description: 'Notification not found' })
  async markAsRead(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: { id: string },
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const notification = await this.notificationsService.markAsRead(
      tenantId,
      user.id,
      id,
    );

    // Push updated unread count via WebSocket
    const unreadCount = await this.notificationsService.getUnreadCount(
      tenantId,
      user.id,
    );
    this.gateway.emitUnreadCount(user.id, unreadCount);

    return notification;
  }
}
