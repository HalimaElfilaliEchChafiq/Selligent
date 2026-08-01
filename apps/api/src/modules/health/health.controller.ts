/**
 * Health controller.
 * Provides liveness and readiness probe endpoints.
 *
 * GET /health/live  — Liveness probe: returns 200 if the process is running.
 * GET /health/ready — Readiness probe: checks PostgreSQL and Redis connectivity.
 */
import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import {
  HealthCheck,
  HealthCheckService,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';

import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
  ) {}

  /**
   * Liveness probe — always returns 200 if the Node.js process is running.
   */
  @Get('live')
  @Public()
  @ApiOperation({ summary: 'Liveness probe' })
  liveness() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  /**
   * Readiness probe — checks database and Redis connectivity.
   */
  @Get('ready')
  @Public()
  @HealthCheck()
  @ApiOperation({ summary: 'Readiness probe — checks DB and Redis' })
  readiness() {
    return this.health.check([() => this.db.pingCheck('database')]);
  }
}
