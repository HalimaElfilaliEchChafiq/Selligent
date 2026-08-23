/**
 * MetricsService — owns all Prometheus metric objects.
 *
 * Labels are carefully chosen to avoid cardinality explosion:
 *  - 'route' uses NestJS route patterns (e.g. /api/v1/prospects/:id),
 *    never raw request paths (which can contain UUIDs, emails, etc.)
 *  - No PII, no tokens, no passwords in labels
 */
import { Injectable, OnModuleInit } from '@nestjs/common';
import {
  Registry,
  Counter,
  Histogram,
  Gauge,
  collectDefaultMetrics,
} from 'prom-client';

@Injectable()
export class MetricsService implements OnModuleInit {
  readonly registry = new Registry();

  // ── HTTP metrics ──────────────────────────────────────────────────────────
  readonly httpRequestsTotal: Counter<string>;
  readonly httpRequestDurationMs: Histogram<string>;

  // ── WebSocket metrics ─────────────────────────────────────────────────────
  readonly activeWebSocketConnections: Gauge<string>;

  // ── BullMQ queue depth metrics ────────────────────────────────────────────
  readonly bullQueueWaiting: Gauge<string>;
  readonly bullQueueActive: Gauge<string>;
  readonly bullQueueFailed: Gauge<string>;

  constructor() {
    this.registry.setDefaultLabels({ app: 'selligent-api' });

    this.httpRequestsTotal = new Counter({
      name: 'http_requests_total',
      help: 'Total number of HTTP requests',
      labelNames: ['method', 'route', 'status'],
      registers: [this.registry],
    });

    this.httpRequestDurationMs = new Histogram({
      name: 'http_request_duration_ms',
      help: 'HTTP request duration in milliseconds',
      labelNames: ['method', 'route', 'status'],
      buckets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000],
      registers: [this.registry],
    });

    this.activeWebSocketConnections = new Gauge({
      name: 'active_websocket_connections',
      help: 'Number of currently active WebSocket connections',
      registers: [this.registry],
    });

    this.bullQueueWaiting = new Gauge({
      name: 'bull_queue_waiting',
      help: 'Number of jobs waiting in BullMQ queue',
      labelNames: ['queue'],
      registers: [this.registry],
    });

    this.bullQueueActive = new Gauge({
      name: 'bull_queue_active',
      help: 'Number of jobs actively processing in BullMQ queue',
      labelNames: ['queue'],
      registers: [this.registry],
    });

    this.bullQueueFailed = new Gauge({
      name: 'bull_queue_failed',
      help: 'Number of failed jobs in BullMQ queue',
      labelNames: ['queue'],
      registers: [this.registry],
    });
  }

  onModuleInit(): void {
    // Collect Node.js default metrics (heap, GC, event loop lag, etc.)
    collectDefaultMetrics({ register: this.registry });
  }

  async getMetrics(): Promise<string> {
    return this.registry.metrics();
  }

  /** Safe route normalisation — strips dynamic segments to prevent label explosion */
  normaliseRoute(path: string): string {
    return path
      .replace(/\/[0-9a-f-]{36}/gi, '/:id') // UUIDs
      .replace(/\/\d+/g, '/:id') // numeric IDs
      .replace(/\?.*$/, '') // query strings
      .substring(0, 128); // cap length
  }
}
