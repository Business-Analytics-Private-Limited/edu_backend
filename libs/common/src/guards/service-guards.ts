/**
 * The guards every service runs before each endpoint, in this order (ADR-0040):
 *   1. VisitorThrottlerGuard   too many requests from one person or address? → 429
 *   2. CallerGuard      who is calling? (sent by the gateway)  → 401
 *   3. AccessGuard      allowed by the endpoint's decorator?   → 403
 * Put `...SERVICE_GUARDS` in the providers of a service's root module.
 */
import { ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { CONTEXT_HEADER, readContext } from '../context/caller-token';
import { AccessGuard } from './access.guard';
import { CallerGuard } from './caller.guard';

/**
 * The request limit (ADR-0044): per person when somebody is logged in, because a whole college
 * shares one internet address; per address for everyone else (login, devices). Calls between
 * services (/internal/...) aren't limited: those all come from the same few addresses, and the
 * gateway never lets visitors reach them.
 */
@Injectable()
export class VisitorThrottlerGuard extends ThrottlerGuard {
  protected override async shouldSkip(context: ExecutionContext): Promise<boolean> {
    const url: string = context.switchToHttp().getRequest().originalUrl ?? '';
    return url.startsWith('/internal/') || super.shouldSkip(context);
  }

  /** Whose requests are counted together. */
  protected override async getTracker(request: Request): Promise<string> {
    const token = request.headers[CONTEXT_HEADER];
    if (typeof token === 'string') {
      try {
        const caller = readContext(token);
        if (caller.kind === 'user') return `user:${caller.user.id}`;
      } catch {
        // Not a token of the gateway: CallerGuard refuses it next. Count the address.
      }
    }
    return request.ip ?? 'unknown';
  }

  /** The web apps show this message to the person, so it says what to do. */
  protected override async throwThrottlingException(): Promise<void> {
    throw new HttpException(
      'Too many requests in a short time. Wait a minute and try again.',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

export const SERVICE_GUARDS = [
  { provide: APP_GUARD, useClass: VisitorThrottlerGuard },
  { provide: APP_GUARD, useClass: CallerGuard },
  { provide: APP_GUARD, useClass: AccessGuard },
];
