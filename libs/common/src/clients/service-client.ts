/**
 * Calls another service over HTTP (ADR-0040). Every typed client (tenant.client.ts, …) uses it.
 *
 *   await this.client.get<Branch>('academic', `/internal/branches/${id}`, { as: user });
 *
 * `as`: the person the call is made for. The other service then applies that person's
 * permissions and organization, as if they had called it. Leave it out for work no person
 * started (events, the alert run): the call is made as this service.
 *
 * An error answer from the other service is passed on with its status and message (e.g. 404
 * "Student not found"), so the caller sees the same answer as before the split. A service that
 * doesn't answer gives 503.
 */
import { HttpException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { currentRequestId } from '../context/request-context';
import { CONTEXT_HEADER, signServiceContext, signUserContext } from '../context/caller-token';
import type { CurrentUser } from '../current-user';
import { serviceUrl, type ServiceName } from '../services';

export interface CallOptions {
  /** The person the call is made for; empty = this service itself. */
  as?: CurrentUser | null;
  /** Query string values; undefined ones are left out. */
  query?: Record<string, string | number | boolean | string[] | undefined | null>;
  body?: unknown;
  /** Give up after this long (default 10 seconds). */
  timeoutMs?: number;
}

@Injectable()
export class ServiceClient {
  /** This service's name, sent when it calls as itself. */
  static self = process.env.SERVICE_NAME ?? 'service';

  get<T>(service: ServiceName, path: string, options: CallOptions = {}) {
    return this.call<T>(service, 'GET', path, options);
  }

  post<T>(service: ServiceName, path: string, options: CallOptions = {}) {
    return this.call<T>(service, 'POST', path, options);
  }

  put<T>(service: ServiceName, path: string, options: CallOptions = {}) {
    return this.call<T>(service, 'PUT', path, options);
  }

  patch<T>(service: ServiceName, path: string, options: CallOptions = {}) {
    return this.call<T>(service, 'PATCH', path, options);
  }

  delete<T>(service: ServiceName, path: string, options: CallOptions = {}) {
    return this.call<T>(service, 'DELETE', path, options);
  }

  async call<T>(
    service: ServiceName,
    method: string,
    path: string,
    options: CallOptions = {},
  ): Promise<T> {
    const res = await this.raw(service, method, path, options);
    const text = await res.text();
    return (text ? safeJson(text) : undefined) as T;
  }

  /**
   * The answer itself, for bodies that aren't JSON (a file's bytes). Error answers are thrown
   * the same way as in call().
   */
  async raw(
    service: ServiceName,
    method: string,
    path: string,
    options: CallOptions = {},
  ): Promise<Response> {
    const url = new URL(`${serviceUrl(service)}${path}`);
    for (const [name, value] of Object.entries(options.query ?? {})) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) value.forEach((v) => url.searchParams.append(name, v));
      else url.searchParams.set(name, String(value));
    }
    const headers: Record<string, string> = {
      [CONTEXT_HEADER]: options.as
        ? signUserContext(options.as)
        : signServiceContext(ServiceClient.self),
      accept: 'application/json',
    };
    const requestId = currentRequestId();
    if (requestId) headers['x-request-id'] = requestId;
    if (options.body !== undefined) headers['content-type'] = 'application/json';

    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
      });
    } catch {
      throw new ServiceUnavailableException(`The ${service} service is not available; try again`);
    }

    if (!res.ok) {
      const text = await res.text();
      const data = text ? safeJson(text) : undefined;
      throw new HttpException(
        typeof data === 'object' && data !== null
          ? data
          : { statusCode: res.status, message: text || 'Error' },
        res.status,
      );
    }
    return res;
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
