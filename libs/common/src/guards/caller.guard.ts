/**
 * STEP 1 of every request in a service: who is calling? (ADR-0040)
 *
 * The gateway has already checked the login token and sent the result in the `x-edu-context`
 * header (context/caller-token.ts). This guard reads it:
 *   - a person      → request.user (the CurrentUser, as before)
 *   - a service     → request.service (for @InternalOnly endpoints)
 * No header, or a bad one, on an endpoint that isn't @Public → 401, with the reason the gateway
 * gave (e.g. "Your session has ended; please log in again").
 */
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AUTH_ERROR_HEADER, CONTEXT_HEADER, readContext } from '../context/caller-token';
import { ACCESS_RULE, AccessRule } from '../decorators/access.decorators';

@Injectable()
export class CallerGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const rule = this.reflector.getAllAndOverride<AccessRule>(ACCESS_RULE, [
      context.getHandler(),
      context.getClass(),
    ]);

    const token = request.headers[CONTEXT_HEADER];
    if (typeof token === 'string' && token) {
      try {
        const caller = readContext(token);
        if (caller.kind === 'user') request.user = caller.user;
        else request.service = caller.service;
        return true;
      } catch {
        if (rule?.kind === 'public') return true;
        throw new UnauthorizedException();
      }
    }
    if (rule?.kind === 'public') return true;
    const reason = request.headers[AUTH_ERROR_HEADER];
    throw new UnauthorizedException(typeof reason === 'string' && reason ? reason : undefined);
  }
}
