/**
 * Handles every request that reaches the gateway:
 *   1. gives it a request id,
 *   2. finds the service that answers it (route-table.service.ts),
 *   3. works out who is calling (caller-context.service.ts),
 *   4. sends it on (proxy.ts) and logs one line when it is done.
 */
import { Injectable, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { serviceUrl } from '@app/common/services';
import { CallerContextService } from './caller-context.service';
import { forward } from './proxy';
import { requestIdOf } from './request-id';
import { RouteTableService } from './route-table.service';

@Injectable()
export class GatewayService {
  private readonly logger = new Logger('Gateway');

  constructor(
    private readonly routes: RouteTableService,
    private readonly callers: CallerContextService,
  ) {}

  async handle(req: Request, res: Response): Promise<void> {
    const started = Date.now();
    const requestId = requestIdOf(req);
    res.setHeader('x-request-id', requestId);

    const path = (req.originalUrl ?? req.url).split('?')[0];
    const route = await this.routes.find(req.method, path);
    if (!route) {
      res.status(404).json({ statusCode: 404, message: `Cannot ${req.method} ${path}` });
      return;
    }

    let context: Record<string, string>;
    try {
      context = await this.callers.headersFor(req);
    } catch {
      res.status(503).json({ statusCode: 503, message: 'Login check not available; try again' });
      return;
    }
    await forward(req, res, {
      target: serviceUrl(route.service),
      clientIp: req.socket.remoteAddress,
      headers: { 'x-request-id': requestId, ...context },
    });
    // A token used to log out is no good any more, even within the cache time.
    if (path === '/api/v1/auth/logout' && res.statusCode < 300) this.callers.forget(req);

    this.logger.log(
      JSON.stringify({
        requestId,
        method: req.method,
        path,
        service: route.service,
        status: res.statusCode,
        ms: Date.now() - started,
      }),
    );
  }
}
