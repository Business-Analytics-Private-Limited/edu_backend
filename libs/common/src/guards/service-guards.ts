/**
 * The guards every service runs before each endpoint, in this order (ADR-0040):
 *   1. VisitorThrottlerGuard   too many requests from one address? → 429
 *   2. CallerGuard      who is calling? (sent by the gateway)  → 401
 *   3. AccessGuard      allowed by the endpoint's decorator?   → 403
 * Put `...SERVICE_GUARDS` in the providers of a service's root module.
 */
import { ExecutionContext, Injectable } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AccessGuard } from './access.guard';
import { CallerGuard } from './caller.guard';

/**
 * The request limit per visitor's address, except for calls between services (/internal/...):
 * those all come from the same few addresses, and the gateway never lets visitors reach them.
 */
@Injectable()
export class VisitorThrottlerGuard extends ThrottlerGuard {
  protected override async shouldSkip(context: ExecutionContext): Promise<boolean> {
    const url: string = context.switchToHttp().getRequest().originalUrl ?? '';
    return url.startsWith('/internal/') || super.shouldSkip(context);
  }
}

export const SERVICE_GUARDS = [
  { provide: APP_GUARD, useClass: VisitorThrottlerGuard },
  { provide: APP_GUARD, useClass: CallerGuard },
  { provide: APP_GUARD, useClass: AccessGuard },
];
