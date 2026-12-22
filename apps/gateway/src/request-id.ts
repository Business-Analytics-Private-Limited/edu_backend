/**
 * Every request gets an id (x-request-id), passed to the service and returned to the caller, so
 * one request can be followed through the logs of every service it touched. A caller's own id
 * is kept if it looks safe.
 */
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export function requestIdOf(req: IncomingMessage): string {
  const given = req.headers['x-request-id'];
  if (typeof given === 'string' && /^[A-Za-z0-9._-]{8,100}$/.test(given)) return given;
  return randomUUID();
}
