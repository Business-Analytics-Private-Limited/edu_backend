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

/** Calls that change what Identity says about the person (see the end of handle()). */
const FORGET_AFTER = [
  '/api/v1/auth/logout',
  '/api/v1/auth/change-password',
  '/api/v1/auth/two-factor/setup',
  '/api/v1/auth/two-factor/enable',
  '/api/v1/auth/two-factor/disable',
];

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
    // After a logout the token is no good any more, and after a password change the person no longer
    // has a temporary password; two-step login changes what the account page shows. Ask Identity
    // again, even within the cache time.
    if (FORGET_AFTER.includes(path) && res.statusCode < 300) this.callers.forget(req);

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
