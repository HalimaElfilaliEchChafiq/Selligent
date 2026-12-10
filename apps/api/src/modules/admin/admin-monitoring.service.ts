/**
 * AdminMonitoringService — system health and queue depth monitoring.
 *
 * Aggregates data from:
 *  - PostgreSQL (connection ping)
 *  - Redis (ping latency)
 *  - Bull queues (job depths per queue)
 *  - Audit logs (error rate analysis)
 */
import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export interface SystemHealth {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  components: {
    database: { status: 'up' | 'down'; latencyMs: number };
    redis: { status: 'up' | 'down'; latencyMs: number };
    queues: {
      status: 'up' | 'degraded' | 'down';
      totalPending: number;
      totalFailed: number;
    };
  };
}

export interface QueueStats {
  name: string;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
}

export interface ErrorRateSummary {
  period: string;
  totalErrors: number;
  byAction: Array<{ action: string; count: number }>;
  topAffectedTenants: Array<{ tenantId: string | null; count: number }>;
}

@Injectable()
export class AdminMonitoringService {
  private readonly logger = new Logger(AdminMonitoringService.name);
  private redis: Redis;

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
  ) {
    this.redis = new Redis({
      host: config.get<string>('redis.host', 'localhost'),
      port: config.get<number>('redis.port', 6379),
      password: config.get<string>('redis.password') || undefined,
      lazyConnect: true,
    });
    this.redis.on('error', () => {
      /* suppress — handled in health check */
    });
  }

  async getSystemHealth(): Promise<SystemHealth> {
    const [dbResult, redisResult, queueResult] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
      this.checkQueues(),
    ]);

    const allUp = dbResult.status === 'up' && redisResult.status === 'up';
    const anyDown = dbResult.status === 'down' || redisResult.status === 'down';

    const status: 'healthy' | 'degraded' | 'unhealthy' = anyDown
      ? 'unhealthy'
      : queueResult.status === 'degraded'
        ? 'degraded'
        : 'healthy';

    return {
      status,
      timestamp: new Date().toISOString(),
      components: {
        database: dbResult,
        redis: redisResult,
        queues: queueResult,
      },
    };
  }

  async getQueueStats(): Promise<QueueStats[]> {
    // Bull queues store jobs in Redis with key pattern: bull:<queue-name>:*
    // We read job counts directly from Redis sorted sets / lists.
    const knownQueues = [
      'email',
      'ai',
      'conversations',
      'notifications',
      'crm-sync',
      'exports',
    ];
    const stats: QueueStats[] = [];

    for (const queueName of knownQueues) {
      try {
        const [waiting, active, completed, failed, delayed] = await Promise.all(
          [
            this.redis.llen(`bull:${queueName}:wait`),
            this.redis.llen(`bull:${queueName}:active`),
            this.redis.zcard(`bull:${queueName}:completed`),
            this.redis.zcard(`bull:${queueName}:failed`),
            this.redis.zcard(`bull:${queueName}:delayed`),
          ],
        );
        stats.push({
          name: queueName,
          waiting,
          active,
          completed,
          failed,
          delayed,
        });
      } catch {
        stats.push({
          name: queueName,
          waiting: -1,
          active: -1,
          completed: -1,
          failed: -1,
          delayed: -1,
        });
      }
    }

    return stats;
  }

  async getErrorRates(requestedHours = 24): Promise<ErrorRateSummary> {
    // Bounded integer, passed as a query parameter (never concatenated).
    const hours = Number.isFinite(requestedHours)
      ? Math.min(Math.max(Math.trunc(requestedHours), 1), 24 * 90)
      : 24;
    try {
      const [byAction, byTenant, total] = await Promise.all([
        this.dataSource.query<Array<{ action: string; count: string }>>(
          `SELECT action, COUNT(*) AS count
           FROM audit_logs
           WHERE (action LIKE '%.failed%' OR action LIKE '%.error%')
             AND created_at >= NOW() - make_interval(hours => $1)
           GROUP BY action
           ORDER BY count DESC
           LIMIT 20`,
          [hours],
        ),
        this.dataSource.query<
          Array<{ tenant_id: string | null; count: string }>
        >(
          `SELECT tenant_id, COUNT(*) AS count
           FROM audit_logs
           WHERE (action LIKE '%.failed%' OR action LIKE '%.error%')
             AND created_at >= NOW() - make_interval(hours => $1)
           GROUP BY tenant_id
           ORDER BY count DESC
           LIMIT 10`,
          [hours],
        ),
        this.dataSource.query<[{ count: string }]>(
          `SELECT COUNT(*) AS count FROM audit_logs
           WHERE (action LIKE '%.failed%' OR action LIKE '%.error%')
             AND created_at >= NOW() - make_interval(hours => $1)`,
          [hours],
        ),
      ]);

      return {
        period: `Last ${hours} hours`,
        totalErrors: parseInt(total[0].count, 10),
        byAction: byAction.map((r) => ({
          action: r.action,
          count: parseInt(r.count, 10),
        })),
        topAffectedTenants: byTenant.map((r) => ({
          tenantId: r.tenant_id,
          count: parseInt(r.count, 10),
        })),
      };
    } catch (err) {
      this.logger.error(`Error rate query failed: ${String(err)}`);
      return {
        period: `Last ${hours} hours`,
        totalErrors: 0,
        byAction: [],
        topAffectedTenants: [],
      };
    }
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  private async checkDatabase(): Promise<{
    status: 'up' | 'down';
    latencyMs: number;
  }> {
    const start = Date.now();
    try {
      await this.dataSource.query('SELECT 1');
      return { status: 'up', latencyMs: Date.now() - start };
    } catch {
      return { status: 'down', latencyMs: Date.now() - start };
    }
  }

  private async checkRedis(): Promise<{
    status: 'up' | 'down';
    latencyMs: number;
  }> {
    const start = Date.now();
    try {
      await this.redis.ping();
      return { status: 'up', latencyMs: Date.now() - start };
    } catch {
      return { status: 'down', latencyMs: Date.now() - start };
    }
  }

  private async checkQueues(): Promise<{
    status: 'up' | 'degraded' | 'down';
    totalPending: number;
    totalFailed: number;
  }> {
    try {
      const stats = await this.getQueueStats();
      const totalPending = stats.reduce(
        (a, s) => a + Math.max(s.waiting, 0),
        0,
      );
      const totalFailed = stats.reduce((a, s) => a + Math.max(s.failed, 0), 0);
      const status = totalFailed > 100 ? 'degraded' : 'up';
      return { status, totalPending, totalFailed };
    } catch {
      return { status: 'down', totalPending: 0, totalFailed: 0 };
    }
  }
}
