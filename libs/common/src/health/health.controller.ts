/**
 * GET /api/v1/health on one service: is it running, and can it reach its database?
 * 200 { status: 'ok', database: 'ok' } or 503 { status: 'down', database: 'down' }.
 *
 * Used by Docker / hosting health checks on each service and by the gateway, whose own
 * /api/v1/health asks every service (apps/gateway/src/health.ts). Left out of the service's API
 * document, so the gateway doesn't send /api/v1/health here.
 */
import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../decorators/access.decorators';
import { HealthCheck } from './health-check';

@ApiExcludeController()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthCheck) {}

  @Get()
  @Public()
  async check(@Res({ passthrough: true }) res: Response) {
    const result = await this.health.run();
    if (result.status !== 'ok') res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return result;
  }
}
