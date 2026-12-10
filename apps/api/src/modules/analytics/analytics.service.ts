/**
 * AnalyticsService — event tracking, metric aggregation, dashboard API.
 *
 * Responsibilities:
 *  1. Event ingestion  — track() writes to analytics_events (append-only)
 *  2. Aggregation worker — @Cron every 5 min, computes metric_snapshots
 *  3. Dashboard queries  — reads snapshots + Redis cache (60s TTL live, 5min aggregates)
 *  4. Export            — JSON / CSV / PDF (PDFKit) generation
 *  5. SaaS admin global dashboard
 *  6. WebSocket push    — after each aggregation cycle, pushes to connected clients
 *
 * Metric names computed:
 *   visitors_count, conversations_count, prospects_count, conversion_rate
 *   quotes_draft, quotes_sent, quotes_accepted, quotes_rejected
 *   appointments_scheduled, appointments_completed, appointments_cancelled
 *   revenue_total, pipeline_weighted_value
 *   ai_response_time_avg, ai_satisfaction_rate, ai_resolution_rate
 *   opportunities_won, opportunities_lost, opportunities_open
 */
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { EventEmitter2 } from '@nestjs/event-emitter';
import Redis from 'ioredis';
import { AnalyticsEvent, AnalyticsEventType } from './entities/event.entity';
import {
  MetricSnapshot,
  MetricSnapshotGranularity,
} from './entities/metric-snapshot.entity';
import {
  DashboardQueryDto,
  DashboardPeriod,
  ExportFormat,
} from './dto/dashboard-query.dto';
import { AnalyticsGateway } from './analytics.gateway';
import { QUEUES } from '../../jobs/jobs.module';

// ─── Result types ──────────────────────────────────────────────────────────────

export interface DashboardMetrics {
  period: { from: string; to: string };
  visitors: { count: number };
  conversations: { count: number };
  prospects: { count: number; conversionRate: number };
  quotes: {
    total: number;
    draft: number;
    sent: number;
    accepted: number;
    rejected: number;
  };
  appointments: {
    total: number;
    scheduled: number;
    completed: number;
    cancelled: number;
  };
  revenue: { total: number; currency: string };
  pipeline: { weightedValue: number };
  opportunities: { open: number; won: number; lost: number };
  ai: {
    responseTimeAvg: number; // ms
    satisfactionRate: number; // 0-1
    resolutionRate: number; // 0-1
  };
  computedAt: string;
}

// ─── Cache TTLs ────────────────────────────────────────────────────────────────
const TTL_REALTIME = 60; // 60s for real-time metrics
const TTL_AGGREGATE = 5 * 60; // 5min for aggregated dashboards
const CACHE_PREFIX = 'analytics:dashboard:';

@Injectable()
export class AnalyticsService implements OnModuleInit {
  private readonly logger = new Logger(AnalyticsService.name);
  private redis!: Redis;

  constructor(
    @InjectRepository(AnalyticsEvent)
    private readonly eventRepository: Repository<AnalyticsEvent>,
    @InjectRepository(MetricSnapshot)
    private readonly snapshotRepository: Repository<MetricSnapshot>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly gateway: AnalyticsGateway,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  onModuleInit(): void {
    this.redis = new Redis({
      host: this.configService.get<string>('redis.host', 'localhost'),
      port: this.configService.get<number>('redis.port', 6379),
      password: this.configService.get<string>('redis.password') || undefined,
      lazyConnect: true,
    });
    this.redis.on('error', (err: Error) =>
      this.logger.warn(`Analytics Redis error: ${err.message}`),
    );
  }

  // ─── 1. Event tracking ────────────────────────────────────────────────────

  async track(
    tenantId: string,
    type: AnalyticsEventType,
    options?: {
      userId?: string;
      resourceType?: string;
      resourceId?: string;
      properties?: Record<string, unknown>;
      sessionId?: string;
      ipAddress?: string;
    },
  ): Promise<void> {
    try {
      const event = this.eventRepository.create({
        tenantId,
        type,
        userId: options?.userId ?? null,
        resourceType: options?.resourceType ?? null,
        resourceId: options?.resourceId ?? null,
        properties: options?.properties ?? {},
        sessionId: options?.sessionId ?? null,
        ipAddress: options?.ipAddress ?? null,
      });
      await this.eventRepository.save(event);
    } catch (err) {
      this.logger.error(`Failed to track event ${type}: ${String(err)}`);
    }
  }

  // ─── 2. Aggregation worker (every 5 minutes) ──────────────────────────────

  @Cron('*/5 * * * *')
  async aggregateMetrics(): Promise<void> {
    this.logger.debug('Aggregation worker: starting');

    try {
      // Get all active tenant IDs from events in last 24h
      const tenantRows = (await this.dataSource.query(`
        SELECT DISTINCT tenant_id FROM analytics_events
        WHERE created_at > NOW() - INTERVAL '24 hours'
      `)) as Array<{ tenant_id: string }>;

      for (const row of tenantRows) {
        await this.computeAndCacheTenantMetrics(row.tenant_id);
      }

      // Global update for SaaS admin
      await this.computeGlobalMetrics();
    } catch (err) {
      this.logger.error(`Aggregation worker failed: ${String(err)}`);
    }
  }

  private async computeAndCacheTenantMetrics(tenantId: string): Promise<void> {
    const now = new Date();
    const periodStart = new Date(now);
    periodStart.setMinutes(0, 0, 0);

    const metrics = await this.computeDashboardMetrics(tenantId, {
      from: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000), // 30d default
      to: now,
    });

    // Persist hourly snapshots for key metrics
    const keyMetrics: Array<[string, number]> = [
      ['visitors_count', metrics.visitors.count],
      ['conversations_count', metrics.conversations.count],
      ['prospects_count', metrics.prospects.count],
      ['conversion_rate', metrics.prospects.conversionRate],
      ['quotes_accepted', metrics.quotes.accepted],
      ['revenue_total', metrics.revenue.total],
      ['pipeline_weighted_value', metrics.pipeline.weightedValue],
      ['appointments_completed', metrics.appointments.completed],
      ['ai_response_time_avg', metrics.ai.responseTimeAvg],
      ['ai_satisfaction_rate', metrics.ai.satisfactionRate],
    ];

    for (const [name, value] of keyMetrics) {
      await this.upsertSnapshot(
        tenantId,
        name,
        value,
        periodStart,
        MetricSnapshotGranularity.HOUR,
      );
      this.gateway.pushSnapshotSaved(tenantId, name, value);
    }

    // Cache full metrics object
    const cacheKey = `${CACHE_PREFIX}${tenantId}:30d`;
    await this.redis.setex(cacheKey, TTL_AGGREGATE, JSON.stringify(metrics));

    // Push WS update
    this.gateway.pushMetricsUpdate(
      tenantId,
      metrics as unknown as Record<string, unknown>,
    );
  }

  private async computeGlobalMetrics(): Promise<void> {
    const totals = (await this.dataSource.query(`
      SELECT
        COUNT(DISTINCT tenant_id) AS tenant_count,
        COUNT(*) FILTER (WHERE type = 'prospect.created') AS total_prospects,
        COUNT(*) FILTER (WHERE type = 'conversation.started') AS total_conversations
      FROM analytics_events
      WHERE created_at > NOW() - INTERVAL '30 days'
    `)) as Array<Record<string, string>>;

    if (totals[0]) {
      this.gateway.pushGlobalUpdate(
        totals[0] as unknown as Record<string, unknown>,
      );
    }
  }

  private async upsertSnapshot(
    tenantId: string,
    metricName: string,
    value: number,
    periodStart: Date,
    granularity: MetricSnapshotGranularity,
  ): Promise<void> {
    const periodEnd = new Date(periodStart.getTime() + 60 * 60 * 1000);
    await this.dataSource.query(
      `
      INSERT INTO metric_snapshots
        (id, tenant_id, metric_name, granularity, period_start, period_end, value, count, dimensions, metadata, created_at)
      VALUES
        (gen_random_uuid(), $1, $2, $3, $4, $5, $6, 1, '{}', '{}', NOW())
      ON CONFLICT (tenant_id, metric_name, granularity, period_start)
      DO UPDATE SET value = EXCLUDED.value, count = metric_snapshots.count + 1
      `,
      [tenantId, metricName, granularity, periodStart, periodEnd, value],
    );
  }

  // ─── 3. Dashboard query ────────────────────────────────────────────────────

  async getDashboard(
    tenantId: string,
    query: DashboardQueryDto,
  ): Promise<DashboardMetrics> {
    const { from, to } = this.resolvePeriod(query);
    const cacheKey = `${CACHE_PREFIX}${tenantId}:${query.period ?? 'custom'}:${from.getTime()}:${to.getTime()}`;

    // Try cache first
    try {
      const cached = await this.redis.get(cacheKey);
      if (cached) return JSON.parse(cached) as DashboardMetrics;
    } catch {
      // Redis unavailable — compute fresh
    }

    const metrics = await this.computeDashboardMetrics(tenantId, { from, to });

    // Cache it
    try {
      const ttl =
        query.period === DashboardPeriod.TODAY ? TTL_REALTIME : TTL_AGGREGATE;
      await this.redis.setex(cacheKey, ttl, JSON.stringify(metrics));
    } catch {
      /* non-fatal */
    }

    return metrics;
  }

  private async computeDashboardMetrics(
    tenantId: string,
    period: { from: Date; to: Date },
  ): Promise<DashboardMetrics> {
    const { from, to } = period;

    const [
      eventCounts,
      quoteStats,
      appointmentStats,
      revenueStats,
      pipelineStats,
      aiStats,
    ] = await Promise.all([
      this.getEventCounts(tenantId, from, to),
      this.getQuoteStats(tenantId, from, to),
      this.getAppointmentStats(tenantId, from, to),
      this.getRevenueStats(tenantId, from, to),
      this.getPipelineStats(tenantId),
      this.getAiStats(tenantId, from, to),
    ]);
    const activity = await this.getActivityStats(tenantId, from, to);

    // Funnel counts come from the business tables themselves. The
    // analytics_events log is only filled by explicit tracking calls, so
    // relying on it alone left the dashboard at zero for real activity.
    const prospectsCreated = Math.max(
      activity.prospects,
      eventCounts['prospect.created'] ?? 0,
    );
    const prospectsConverted = Math.max(
      activity.converted,
      eventCounts['prospect.converted'] ?? 0,
    );

    return {
      period: { from: from.toISOString(), to: to.toISOString() },
      visitors: {
        count: Math.max(activity.visitors, eventCounts['widget.opened'] ?? 0),
      },
      conversations: {
        count: Math.max(
          activity.conversations,
          eventCounts['conversation.started'] ?? 0,
        ),
      },
      prospects: {
        count: prospectsCreated,
        conversionRate:
          prospectsCreated > 0
            ? Math.round((prospectsConverted / prospectsCreated) * 10000) / 100
            : 0,
      },
      quotes: {
        total: quoteStats.total,
        draft: quoteStats.draft,
        sent: quoteStats.sent,
        accepted: quoteStats.accepted,
        rejected: quoteStats.rejected,
      },
      appointments: {
        total: appointmentStats.total,
        scheduled: appointmentStats.scheduled,
        completed: appointmentStats.completed,
        cancelled: appointmentStats.cancelled,
      },
      revenue: {
        total: revenueStats.total,
        currency: activity.currency,
      },
      pipeline: { weightedValue: pipelineStats.weightedValue },
      opportunities: {
        open: pipelineStats.open,
        won: pipelineStats.won,
        lost: pipelineStats.lost,
      },
      ai: aiStats,
      computedAt: new Date().toISOString(),
    };
  }

  // ─── SQL helpers ───────────────────────────────────────────────────────────

  private async getEventCounts(
    tenantId: string,
    from: Date,
    to: Date,
  ): Promise<Record<string, number>> {
    const rows = (await this.dataSource.query(
      `
      SELECT type, COUNT(*) AS count
      FROM analytics_events
      WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3
      GROUP BY type
      `,
      [tenantId, from, to],
    )) as Array<{ type: string; count: string }>;

    return rows.reduce<Record<string, number>>((acc, row) => {
      acc[row.type] = parseInt(row.count, 10);
      return acc;
    }, {});
  }

  private async getQuoteStats(tenantId: string, from: Date, to: Date) {
    const rows = (await this.dataSource.query(
      `
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status = 'draft')    AS draft,
        COUNT(*) FILTER (WHERE status = 'sent')     AS sent,
        COUNT(*) FILTER (WHERE status = 'accepted') AS accepted,
        COUNT(*) FILTER (WHERE status = 'rejected') AS rejected
      FROM quotes
      WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3 AND deleted_at IS NULL
      `,
      [tenantId, from, to],
    )) as Array<Record<string, string>>;

    const r = rows[0] ?? {};
    return {
      total: parseInt(r['total'] ?? '0', 10),
      draft: parseInt(r['draft'] ?? '0', 10),
      sent: parseInt(r['sent'] ?? '0', 10),
      accepted: parseInt(r['accepted'] ?? '0', 10),
      rejected: parseInt(r['rejected'] ?? '0', 10),
    };
  }

  private async getAppointmentStats(tenantId: string, from: Date, to: Date) {
    const rows = (await this.dataSource.query(
      `
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status = 'scheduled')  AS scheduled,
        COUNT(*) FILTER (WHERE status = 'completed')  AS completed,
        COUNT(*) FILTER (WHERE status = 'cancelled')  AS cancelled
      FROM appointments
      WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3 AND deleted_at IS NULL
      `,
      [tenantId, from, to],
    )) as Array<Record<string, string>>;

    const r = rows[0] ?? {};
    return {
      total: parseInt(r['total'] ?? '0', 10),
      scheduled: parseInt(r['scheduled'] ?? '0', 10),
      completed: parseInt(r['completed'] ?? '0', 10),
      cancelled: parseInt(r['cancelled'] ?? '0', 10),
    };
  }

  private async getRevenueStats(tenantId: string, from: Date, to: Date) {
    const rows = (await this.dataSource.query(
      `
      SELECT COALESCE(SUM(total_amount), 0) AS total
      FROM quotes
      WHERE tenant_id = $1 AND status = 'accepted'
        AND accepted_at BETWEEN $2 AND $3
        AND deleted_at IS NULL
      `,
      [tenantId, from, to],
    )) as Array<{ total: string }>;

    return { total: parseFloat(rows[0]?.total ?? '0') };
  }

  private async getPipelineStats(tenantId: string) {
    const rows = (await this.dataSource.query(
      `
      SELECT
        COALESCE(SUM(value * probability / 100.0), 0) AS weighted_value,
        COUNT(*) FILTER (WHERE status NOT IN ('won', 'lost')) AS open_count,
        COUNT(*) FILTER (WHERE status = 'won') AS won_count,
        COUNT(*) FILTER (WHERE status = 'lost') AS lost_count
      FROM opportunities
      WHERE tenant_id = $1 AND deleted_at IS NULL
      `,
      [tenantId],
    )) as Array<Record<string, string>>;

    return {
      weightedValue: parseFloat(rows[0]?.['weighted_value'] ?? '0'),
      open: parseInt(rows[0]?.['open_count'] ?? '0', 10),
      won: parseInt(rows[0]?.['won_count'] ?? '0', 10),
      lost: parseInt(rows[0]?.['lost_count'] ?? '0', 10),
    };
  }

  private async getAiStats(tenantId: string, from: Date, to: Date) {
    // Response time: delay between each visitor message and the next
    // assistant reply in the same conversation.
    // Resolution: share of AI-handled conversations never handed to a human.
    // Satisfaction: only known when the widget sends a rating event.
    const [timing, resolution, satisfaction] = await Promise.all([
      this.dataSource.query(
        `
        SELECT COALESCE(AVG(EXTRACT(EPOCH FROM (r.created_at - u.created_at)) * 1000), 0) AS avg_ms
        FROM messages u
        JOIN LATERAL (
          SELECT a.created_at FROM messages a
          WHERE a.conversation_id = u.conversation_id
            AND a.role = 'assistant' AND a.created_at > u.created_at
          ORDER BY a.created_at LIMIT 1
        ) r ON TRUE
        WHERE u.tenant_id = $1 AND u.role = 'user'
          AND u.created_at BETWEEN $2 AND $3
        `,
        [tenantId, from, to],
      ) as Promise<Array<{ avg_ms: string }>>,
      this.dataSource.query(
        `
        SELECT COALESCE(
          COUNT(*) FILTER (WHERE status <> 'transferred')::numeric
          / NULLIF(COUNT(*), 0), 0) AS rate
        FROM conversations
        WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3
          AND EXISTS (SELECT 1 FROM messages m
                      WHERE m.conversation_id = conversations.id AND m.role = 'assistant')
        `,
        [tenantId, from, to],
      ) as Promise<Array<{ rate: string }>>,
      this.dataSource.query(
        `
        SELECT COALESCE(AVG((properties->>'satisfaction')::numeric), 0) AS avg
        FROM analytics_events
        WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3
          AND properties ? 'satisfaction'
        `,
        [tenantId, from, to],
      ) as Promise<Array<{ avg: string }>>,
    ]);

    return {
      responseTimeAvg: Math.round(parseFloat(timing[0]?.avg_ms ?? '0')),
      satisfactionRate: parseFloat(satisfaction[0]?.avg ?? '0'),
      resolutionRate:
        Math.round(parseFloat(resolution[0]?.rate ?? '0') * 1000) / 1000,
    };
  }

  /** Funnel counts read from the business tables for one tenant and period. */
  private async getActivityStats(tenantId: string, from: Date, to: Date) {
    const rows = (await this.dataSource.query(
      `
      SELECT
        (SELECT COUNT(*) FROM visitors
          WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3
            AND deleted_at IS NULL) AS visitors,
        (SELECT COUNT(*) FROM conversations
          WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3) AS conversations,
        (SELECT COUNT(*) FROM prospects
          WHERE tenant_id = $1 AND created_at BETWEEN $2 AND $3
            AND deleted_at IS NULL) AS prospects,
        (SELECT COUNT(*) FROM prospects p
          WHERE p.tenant_id = $1 AND p.created_at BETWEEN $2 AND $3
            AND p.deleted_at IS NULL
            AND (p.status = 'converted'
                 OR EXISTS (SELECT 1 FROM quotes q
                            WHERE q.prospect_id = p.id AND q.status = 'accepted'
                              AND q.deleted_at IS NULL))) AS converted,
        (SELECT default_currency FROM tenants WHERE id = $1) AS currency
      `,
      [tenantId, from, to],
    )) as Array<Record<string, string | null>>;

    const r = rows[0] ?? {};
    const n = (k: string) => parseInt(r[k] ?? '0', 10) || 0;
    return {
      visitors: n('visitors'),
      conversations: n('conversations'),
      prospects: n('prospects'),
      converted: n('converted'),
      currency: r['currency'] || 'EUR',
    };
  }

  // ─── 4. SaaS admin global dashboard ───────────────────────────────────────

  async getGlobalDashboard(query: DashboardQueryDto): Promise<{
    tenants: number;
    totalProspects: number;
    totalConversations: number;
    totalRevenue: number;
    activeToday: number;
    topTenants: Array<{ tenantId: string; conversations: number }>;
  }> {
    const { from, to } = this.resolvePeriod(query);
    const cacheKey = `${CACHE_PREFIX}global:${from.getTime()}:${to.getTime()}`;

    try {
      const cached = await this.redis.get(cacheKey);
      if (cached) return JSON.parse(cached);
    } catch {
      /* skip */
    }

    const [overview, topTenants] = await Promise.all([
      this.dataSource.query(
        `
        SELECT
          COUNT(DISTINCT tenant_id) AS tenants,
          COUNT(*) FILTER (WHERE type = 'prospect.created') AS total_prospects,
          COUNT(*) FILTER (WHERE type = 'conversation.started') AS total_conversations
        FROM analytics_events
        WHERE created_at BETWEEN $1 AND $2
        `,
        [from, to],
      ) as Promise<Array<Record<string, string>>>,
      this.dataSource.query(
        `
        SELECT tenant_id,
               COUNT(*) FILTER (WHERE type = 'conversation.started') AS conversations
        FROM analytics_events
        WHERE created_at BETWEEN $1 AND $2
        GROUP BY tenant_id
        ORDER BY conversations DESC
        LIMIT 10
        `,
        [from, to],
      ) as Promise<Array<{ tenant_id: string; conversations: string }>>,
    ]);

    const activeToday =
      (
        (await this.dataSource.query(`
      SELECT COUNT(DISTINCT tenant_id) AS count
      FROM analytics_events
      WHERE created_at > NOW() - INTERVAL '24 hours'
    `)) as Array<{ count: string }>
      )[0]?.count ?? '0';

    const revenueRows = (await this.dataSource.query(
      `
      SELECT COALESCE(SUM(total_amount), 0) AS total
      FROM quotes WHERE status = 'accepted' AND accepted_at BETWEEN $1 AND $2
    `,
      [from, to],
    )) as Array<{ total: string }>;

    const result = {
      tenants: parseInt(
        (overview as Array<Record<string, string>>)[0]?.['tenants'] ?? '0',
        10,
      ),
      totalProspects: parseInt(
        (overview as Array<Record<string, string>>)[0]?.['total_prospects'] ??
          '0',
        10,
      ),
      totalConversations: parseInt(
        (overview as Array<Record<string, string>>)[0]?.[
          'total_conversations'
        ] ?? '0',
        10,
      ),
      totalRevenue: parseFloat(revenueRows[0]?.total ?? '0'),
      activeToday: parseInt(activeToday, 10),
      topTenants: (
        topTenants as Array<{ tenant_id: string; conversations: string }>
      ).map((r) => ({
        tenantId: r.tenant_id,
        conversations: parseInt(r.conversations, 10),
      })),
    };

    try {
      await this.redis.setex(cacheKey, TTL_AGGREGATE, JSON.stringify(result));
    } catch {
      /* non-fatal */
    }

    return result;
  }

  // ─── 5. Exports ────────────────────────────────────────────────────────────

  async export(
    tenantId: string,
    query: DashboardQueryDto,
    format: ExportFormat,
    metricNames?: string[],
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const { from, to } = this.resolvePeriod(query);

    // Retrieve raw snapshot data for the period
    const qb = this.snapshotRepository
      .createQueryBuilder('s')
      .where('s.tenantId = :tenantId', { tenantId })
      .andWhere('s.periodStart BETWEEN :from AND :to', { from, to })
      .orderBy('s.periodStart', 'ASC');

    if (metricNames?.length) {
      qb.andWhere('s.metricName IN (:...names)', { names: metricNames });
    }

    const snapshots = await qb.getMany();
    const dashboard = await this.computeDashboardMetrics(tenantId, {
      from,
      to,
    });

    switch (format) {
      case ExportFormat.CSV:
        return this.exportCsv(snapshots, dashboard);
      case ExportFormat.PDF:
        return this.exportPdf(dashboard);
      default:
        return this.exportJson(snapshots, dashboard);
    }
  }

  private exportJson(
    snapshots: MetricSnapshot[],
    dashboard: DashboardMetrics,
  ): { buffer: Buffer; mimeType: string; filename: string } {
    const payload = { dashboard, snapshots };
    return {
      buffer: Buffer.from(JSON.stringify(payload, null, 2)),
      mimeType: 'application/json',
      filename: `analytics-${Date.now()}.json`,
    };
  }

  private exportCsv(
    snapshots: MetricSnapshot[],
    dashboard: DashboardMetrics,
  ): { buffer: Buffer; mimeType: string; filename: string } {
    const headers = [
      'period_start',
      'period_end',
      'metric_name',
      'value',
      'count',
    ];
    const rows = snapshots.map((s) =>
      [
        s.periodStart.toISOString(),
        s.periodEnd.toISOString(),
        s.metricName,
        s.value,
        s.count,
      ].join(','),
    );

    // Also append a summary block
    const summary = [
      '',
      '# Dashboard Summary',
      `# Period: ${dashboard.period.from} to ${dashboard.period.to}`,
      `visitors,${dashboard.visitors.count}`,
      `conversations,${dashboard.conversations.count}`,
      `prospects,${dashboard.prospects.count}`,
      `conversion_rate,${dashboard.prospects.conversionRate}%`,
      `quotes_accepted,${dashboard.quotes.accepted}`,
      `revenue_total,${dashboard.revenue.total}`,
      `pipeline_weighted_value,${dashboard.pipeline.weightedValue}`,
    ];

    const csv = [headers.join(','), ...rows, ...summary].join('\n');
    return {
      buffer: Buffer.from(csv, 'utf8'),
      mimeType: 'text/csv',
      filename: `analytics-${Date.now()}.csv`,
    };
  }

  private async exportPdf(
    dashboard: DashboardMetrics,
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const PDFDocument = require('pdfkit') as typeof import('pdfkit');

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header
      doc.rect(0, 0, doc.page.width, 80).fill('#6046d1');
      doc
        .font('Helvetica-Bold')
        .fontSize(24)
        .fillColor('#ffffff')
        .text('Analytics Dashboard', 50, 25);
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#ffffff')
        .text(
          `${dashboard.period.from.slice(0, 10)} → ${dashboard.period.to.slice(0, 10)}`,
          50,
          55,
        );

      let y = 110;

      const section = (
        title: string,
        items: Array<[string, string | number]>,
      ) => {
        doc
          .font('Helvetica-Bold')
          .fontSize(13)
          .fillColor('#1e2535')
          .text(title, 50, y);
        y += 22;
        for (const [label, value] of items) {
          doc
            .font('Helvetica')
            .fontSize(10)
            .fillColor('#374151')
            .text(label, 60, y, { continued: true })
            .fillColor('#6046d1')
            .text(` ${String(value)}`, { align: 'right' });
          y += 16;
        }
        y += 10;
      };

      section('Visitors & Conversations', [
        ['Visitors', dashboard.visitors.count],
        ['Conversations', dashboard.conversations.count],
        ['Prospects', dashboard.prospects.count],
        ['Conversion Rate', `${dashboard.prospects.conversionRate}%`],
      ]);

      section('Quotes', [
        ['Total', dashboard.quotes.total],
        ['Accepted', dashboard.quotes.accepted],
        ['Rejected', dashboard.quotes.rejected],
      ]);

      section('Revenue & Pipeline', [
        ['Revenue', `$${dashboard.revenue.total.toFixed(2)}`],
        [
          'Pipeline (Weighted)',
          `$${dashboard.pipeline.weightedValue.toFixed(2)}`,
        ],
      ]);

      section('AI Performance', [
        ['Avg Response Time', `${dashboard.ai.responseTimeAvg.toFixed(0)}ms`],
        [
          'Satisfaction',
          `${(dashboard.ai.satisfactionRate * 100).toFixed(1)}%`,
        ],
        [
          'Resolution Rate',
          `${(dashboard.ai.resolutionRate * 100).toFixed(1)}%`,
        ],
      ]);

      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#9ca3af')
        .text(
          `Generated by Selligent · ${new Date().toUTCString()}`,
          50,
          doc.page.height - 40,
          {
            width: doc.page.width - 100,
            align: 'center',
          },
        );

      doc.end();
    });

    return {
      buffer,
      mimeType: 'application/pdf',
      filename: `analytics-${Date.now()}.pdf`,
    };
  }

  // ─── Period resolver ───────────────────────────────────────────────────────

  resolvePeriod(query: DashboardQueryDto): { from: Date; to: Date } {
    const now = new Date();
    const to = query.to ? new Date(query.to) : now;

    switch (query.period) {
      case DashboardPeriod.TODAY: {
        const from = new Date(now);
        from.setUTCHours(0, 0, 0, 0);
        return { from, to };
      }
      case DashboardPeriod.LAST_7D:
        return { from: new Date(now.getTime() - 7 * 86_400_000), to };
      case DashboardPeriod.LAST_90D:
        return { from: new Date(now.getTime() - 90 * 86_400_000), to };
      case DashboardPeriod.LAST_1Y:
        return { from: new Date(now.getTime() - 365 * 86_400_000), to };
      case DashboardPeriod.CUSTOM:
        return {
          from: query.from
            ? new Date(query.from)
            : new Date(now.getTime() - 30 * 86_400_000),
          to,
        };
      default: // 30d
        return { from: new Date(now.getTime() - 30 * 86_400_000), to };
    }
  }

  // ─── Snapshot history ──────────────────────────────────────────────────────

  async getMetricHistory(
    tenantId: string,
    metricName: string,
    granularity: MetricSnapshotGranularity,
    from: Date,
    to: Date,
  ): Promise<MetricSnapshot[]> {
    return this.snapshotRepository.find({
      where: { tenantId, metricName, granularity },
      order: { periodStart: 'ASC' },
    });
  }
}
