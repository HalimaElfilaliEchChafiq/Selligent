/**
 * MetricsInterceptor — records HTTP request count and latency per route.
 *
 * Uses NestJS route metadata (pattern) instead of the raw URL path
 * to avoid high-cardinality labels with UUIDs/PII.
 */
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request, Response } from 'express';
import { MetricsService } from '../../modules/metrics/metrics.service';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(
    private readonly metrics: MetricsService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const ctx = context.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    const startMs = Date.now();
    const method = req.method;

    return next.handle().pipe(
      tap({
        next: () => this.record(method, req, res, startMs),
        error: () => this.record(method, req, res, startMs),
      }),
    );
  }

  private record(
    method: string,
    req: Request,
    res: Response,
    startMs: number,
  ): void {
    const durationMs = Date.now() - startMs;
    const status = String(res.statusCode);
    // Prefer the NestJS route pattern; fall back to normalised path
    const matched = req.route as { path?: string } | undefined;
    const route = this.metrics.normaliseRoute(matched?.path ?? req.path);

    this.metrics.httpRequestsTotal.inc({ method, route, status });
    this.metrics.httpRequestDurationMs.observe(
      { method, route, status },
      durationMs,
    );
  }
}
