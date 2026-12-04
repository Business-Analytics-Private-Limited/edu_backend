/**
 * The request id of the request being handled, available anywhere in a service without passing
 * it around (Node's AsyncLocalStorage). Service clients send it on, so one request can be
 * followed through every service's log.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

const storage = new AsyncLocalStorage<{ requestId: string }>();

export function currentRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}

/** Express middleware: remembers the request id for the rest of the request. */
export function requestContextMiddleware(req: Request, _res: Response, next: NextFunction) {
  const given = req.headers['x-request-id'];
  const requestId = typeof given === 'string' && given ? given : '-';
  storage.run({ requestId }, next);
}
