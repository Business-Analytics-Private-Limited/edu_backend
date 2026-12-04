/**
 * WHO IS CALLING, passed between the parts of the backend (ADR-0040).
 *
 * The gateway checks the login token once and asks the Identity service who the person is.
 * It then puts that answer (the CurrentUser) into a short-lived internal token, signed with
 * INTERNAL_SECRET, in the header `x-edu-context`. Every service reads the header (CallerGuard)
 * instead of checking the login itself.
 *
 * A service calling another service (clients/service-client.ts) sends the same header: either
 * the person it acts for, or itself ("service" token) for work no person started, like
 * delivering events. Only parts of the backend know INTERNAL_SECRET, so nobody outside can make
 * such a token; the gateway also drops the header from requests that come from outside.
 *
 * The CurrentUser is compressed, because a user with several roles carries long permission
 * lists, and headers must stay small.
 */
import { JwtService } from '@nestjs/jwt';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import type { CurrentUser } from '../current-user';

export const CONTEXT_HEADER = 'x-edu-context';
/** Why the gateway could not accept the login token (e.g. "Your session has ended"). */
export const AUTH_ERROR_HEADER = 'x-edu-auth-error';

/** How long an internal token is valid: long enough for one request and its calls. */
const LIFETIME_SECONDS = 60;

export type Caller = { kind: 'user'; user: CurrentUser } | { kind: 'service'; service: string };

function secret(): string {
  const value = process.env.INTERNAL_SECRET;
  if (!value || value.length < 32) {
    throw new Error('INTERNAL_SECRET is missing or shorter than 32 characters (see .env.example)');
  }
  return value;
}

const jwt = new JwtService({});

/** An internal token for a person. */
export function signUserContext(user: CurrentUser): string {
  const packed = deflateRawSync(Buffer.from(JSON.stringify(user))).toString('base64url');
  return jwt.sign(
    { k: 'u', u: packed },
    { secret: secret(), expiresIn: LIFETIME_SECONDS, issuer: 'eduplatform' },
  );
}

/** An internal token for a service acting on its own (no person behind the call). */
export function signServiceContext(service: string): string {
  return jwt.sign(
    { k: 's', s: service },
    { secret: secret(), expiresIn: LIFETIME_SECONDS, issuer: 'eduplatform' },
  );
}

/** Reads an internal token; throws when it is forged, expired or malformed. */
export function readContext(token: string): Caller {
  const payload = jwt.verify<{ k: 'u' | 's'; u?: string; s?: string }>(token, {
    secret: secret(),
    issuer: 'eduplatform',
  });
  if (payload.k === 'u' && payload.u) {
    const user = JSON.parse(inflateRawSync(Buffer.from(payload.u, 'base64url')).toString());
    return { kind: 'user', user: user as CurrentUser };
  }
  if (payload.k === 's' && payload.s) return { kind: 'service', service: payload.s };
  throw new Error('Unknown internal token');
}
