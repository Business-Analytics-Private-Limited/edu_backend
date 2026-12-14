/**
 * Unit tests of the one-line request log.
 */
import { Logger } from '@nestjs/common';
import { EventEmitter } from 'node:events';
import { RequestLoggerMiddleware } from './request-logger.middleware';

describe('RequestLoggerMiddleware', () => {
  it('logs method, path, status, time and the request id when the answer is sent', () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const response = Object.assign(new EventEmitter(), { statusCode: 201 });
    const next = jest.fn();
    const middleware = new RequestLoggerMiddleware();
    middleware.use(
      {
        method: 'POST',
        originalUrl: '/api/v1/students',
        headers: { 'x-request-id': 'r-1' },
      } as never,
      response as never,
      next,
    );
    expect(next).toHaveBeenCalled();
    response.emit('finish');
    expect(log.mock.calls[0][0]).toMatch(/^POST \/api\/v1\/students 201 \d+ms id=r-1$/);

    middleware.use(
      { method: 'GET', originalUrl: '/x', headers: {} } as never,
      response as never,
      next,
    );
    response.emit('finish');
    expect(log.mock.calls.at(-1)?.[0]).toMatch(/^GET \/x 201 \d+ms$/);
    log.mockRestore();
  });
});
