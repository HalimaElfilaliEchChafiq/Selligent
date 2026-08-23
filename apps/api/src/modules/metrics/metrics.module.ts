/**
 * MetricsModule — exposes GET /metrics Prometheus scrape endpoint.
 *
 * Uses prom-client directly (no @willsoto wrapper) since we own our registry
 * for full control over labels and to avoid the global singleton conflict.
 *
 * Restrict /metrics to internal network access via Nginx/K8s NetworkPolicy.
 */
import { Module } from '@nestjs/common';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';

@Module({
  controllers: [MetricsController],
  providers: [MetricsService],
  exports: [MetricsService],
})
export class MetricsModule {}
