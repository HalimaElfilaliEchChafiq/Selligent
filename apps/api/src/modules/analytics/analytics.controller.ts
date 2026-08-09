/**
 * AnalyticsController — REST endpoints for analytics and dashboard.
 *
 * Base: /api/v1/analytics
 *
 * Routes:
 *  POST /analytics/events/:type        — ingest a tracking event
 *  GET  /analytics/dashboard           — full dashboard metrics (cached)
 *  GET  /analytics/dashboard/global    — SaaS admin cross-tenant dashboard
 *  GET  /analytics/metrics/:name/history — time-series snapshot history
 *  GET  /analytics/export              — export (json|csv|pdf)
 */
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { Response } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { AnalyticsService } from './analytics.service';
import {
  DashboardQueryDto,
  ExportFormat,
  ExportQueryDto,
  TrackEventDto,
} from './dto/dashboard-query.dto';
import { AnalyticsEventType } from './entities/event.entity';
import { MetricSnapshotGranularity } from './entities/metric-snapshot.entity';

interface RequestUser {
  id: string;
  tenantId: string;
  role: string;
}

@ApiTags('Analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  // ─── Event ingestion ────────────────────────────────────────────────────────

  @Post('events/:type')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Ingest a tracking event (fire-and-forget)' })
  @ApiParam({ name: 'type', enum: AnalyticsEventType })
  async trackEvent(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: RequestUser,
    @Param('type') type: AnalyticsEventType,
    @Body() dto: TrackEventDto,
  ) {
    void this.analyticsService.track(tenantId, type, {
      userId: dto.userId ?? user?.id,
      resourceType: dto.resourceType,
      resourceId: dto.resourceId,
      properties: dto.properties,
      sessionId: dto.sessionId,
    });
    return { accepted: true };
  }

  // ─── Dashboard ──────────────────────────────────────────────────────────────

  @Get('dashboard')
  @ApiOperation({
    summary: 'Get pre-aggregated dashboard metrics (Redis-cached)',
  })
  getDashboard(
    @CurrentTenant() tenantId: string,
    @Query() query: DashboardQueryDto,
  ) {
    return this.analyticsService.getDashboard(tenantId, query);
  }

  @Get('dashboard/global')
  @UseGuards(PermissionsGuard)
  @Permissions('analytics:global:read')
  @ApiOperation({ summary: 'SaaS Admin: cross-tenant global dashboard' })
  getGlobalDashboard(@Query() query: DashboardQueryDto) {
    return this.analyticsService.getGlobalDashboard(query);
  }

  // ─── Metric history ─────────────────────────────────────────────────────────

  @Get('metrics/:name/history')
  @ApiOperation({ summary: 'Time-series snapshot history for a single metric' })
  @ApiParam({ name: 'name', description: 'Metric name e.g. visitors_count' })
  @ApiQuery({
    name: 'granularity',
    enum: MetricSnapshotGranularity,
    required: false,
  })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  getMetricHistory(
    @CurrentTenant() tenantId: string,
    @Param('name') name: string,
    @Query('granularity')
    granularity: MetricSnapshotGranularity = MetricSnapshotGranularity.DAY,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const now = new Date();
    return this.analyticsService.getMetricHistory(
      tenantId,
      name,
      granularity,
      from ? new Date(from) : new Date(now.getTime() - 30 * 86_400_000),
      to ? new Date(to) : now,
    );
  }

  // ─── Export ─────────────────────────────────────────────────────────────────

  @Get('export')
  @ApiOperation({ summary: 'Export analytics data as JSON, CSV, or PDF' })
  @ApiQuery({ name: 'format', enum: ExportFormat, required: false })
  async exportData(
    @CurrentTenant() tenantId: string,
    @Query() query: ExportQueryDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const format = query.format ?? ExportFormat.CSV;
    const metricNames = query.metrics?.split(',').map((m) => m.trim());

    const { buffer, mimeType, filename } = await this.analyticsService.export(
      tenantId,
      query,
      format,
      metricNames,
    );

    res.set({
      'Content-Type': mimeType,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });

    return new StreamableFile(buffer);
  }
}
