/**
 * Sends one request on to a service and streams the answer back, unchanged. Bodies are not read
 * by the gateway, so uploads and downloads (files, PDFs, Excel) pass through as they are.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';

/** Headers a caller may never set: only the gateway sets them (ADR-0040). */
export const INTERNAL_HEADERS = ['x-edu-context', 'x-edu-auth-error'];

/** Headers that belong to one connection and are not passed on. */
const HOP_BY_HOP = ['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'host'];

export interface ForwardOptions {
  /** The service's address, e.g. http://localhost:3104. */
  target: string;
  /** Headers the gateway adds (request id, the caller's context). */
  headers: Record<string, string>;
  /** The visitor's address, added to X-Forwarded-For. */
  clientIp: string | undefined;
}

/** The headers sent to the service. */
export function forwardedHeaders(req: IncomingMessage, options: ForwardOptions) {
  const headers: Record<string, string | string[]> = {};
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (HOP_BY_HOP.includes(name) || INTERNAL_HEADERS.includes(name)) continue;
    headers[name] = value;
  }
  const before = req.headers['x-forwarded-for'];
  if (options.clientIp) {
    headers['x-forwarded-for'] = before ? `${before}, ${options.clientIp}` : options.clientIp;
  }
  return { ...headers, ...options.headers };
}

export function forward(
  req: IncomingMessage,
  res: ServerResponse,
  options: ForwardOptions,
): Promise<void> {
  return new Promise((resolve) => {
    const url = new URL(req.url ?? '/', options.target);
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
    const upstream = send(
      url,
      { method: req.method, headers: forwardedHeaders(req, options) },
      (answer) => {
        const headers = { ...answer.headers };
        for (const name of HOP_BY_HOP) delete headers[name];
        res.writeHead(answer.statusCode ?? 502, headers);
        answer.pipe(res);
        answer.on('end', resolve);
        answer.on('error', () => resolve());
      },
    );
    upstream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(503, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({ statusCode: 503, message: 'The service is not available; try again' }),
        );
      } else {
        res.destroy();
      }
      resolve();
    });
    req.pipe(upstream);
  });
}
