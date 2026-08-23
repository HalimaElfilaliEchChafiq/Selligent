/**
 * GET /metrics — Prometheus scrape endpoint.
 *
 * IMPORTANT: Restrict access to this endpoint via network policy / Nginx
 * in production. It is @Public() so that Prometheus can scrape without a JWT,
 * but it should NOT be exposed to the public internet.
 */
import { Controller, Get, Header, Res } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { Response } from 'express';
import { MetricsService } from './metrics.service';
import { Public } from '../../common/decorators/public.decorator';

@Controller()
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get('metrics')
  @Public()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @ApiExcludeEndpoint()
  async getMetrics(@Res() res: Response): Promise<void> {
    const body = await this.metrics.getMetrics();
    res.status(200).send(body);
  }
}
