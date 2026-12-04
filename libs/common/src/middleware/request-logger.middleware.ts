/**
 * Logs one line per request when it finishes, with the gateway's request id, e.g.
 *   GET /api/v1/students 200 12ms id=0193f2…
 * The same id is in the gateway's log line, so one visitor's request can be followed across
 * services. Runs before the guards and controllers (libs/common/src/service-app.ts).
 */
import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(request: Request, response: Response, next: NextFunction) {
    const started = Date.now();
    response.on('finish', () => {
      const id = request.headers['x-request-id'];
      this.logger.log(
        `${request.method} ${request.originalUrl} ${response.statusCode} ` +
          `${Date.now() - started}ms${typeof id === 'string' ? ` id=${id}` : ''}`,
      );
    });
    next();
  }
}
