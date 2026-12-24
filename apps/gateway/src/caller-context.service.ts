/**
 * WHO IS CALLING, worked out once at the gateway (ADR-0040).
 *
 * For a request with "Authorization: Bearer <login token>", the Identity service says who the
 * token belongs to (POST /internal/callers/resolve). The answer goes to the service in the
 * internal header x-edu-context, signed with INTERNAL_SECRET, so services don't each check
 * logins. When Identity refuses the token (expired, logged out, deactivated, suspended), the
 * reason goes in x-edu-auth-error: the service answers 401 with it, unless the endpoint is public.
 *
 * Answers are kept for CALLER_CACHE_SECONDS (default 30): a deactivated user or a suspended
 * organization is blocked within that time. Logging out and changing
 * the password take effect at once for that token.
 */
import { HttpException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { ServiceClient } from '@app/common/clients/service-client';
import {
  AUTH_ERROR_HEADER,
  CONTEXT_HEADER,
  signUserContext,
} from '@app/common/context/caller-token';
import type { CurrentUser } from '@app/common/current-user';

type Answer = { user: CurrentUser } | { error: string };

@Injectable()
export class CallerContextService {
  private readonly cache = new Map<string, { answer: Answer; until: number }>();

  constructor(private readonly client: ServiceClient) {}

  /** Headers that tell the service who is calling. */
  async headersFor(req: IncomingMessage): Promise<Record<string, string>> {
    const token = bearerToken(req);
    if (!token) return {};
    const answer = await this.answerFor(token);
    if ('user' in answer) return { [CONTEXT_HEADER]: signUserContext(answer.user) };
    return { [AUTH_ERROR_HEADER]: answer.error };
  }

  /** Forget a token's answer (after logging out or changing the password with it). */
  forget(req: IncomingMessage): void {
    const token = bearerToken(req);
    if (token) this.cache.delete(keyOf(token));
  }

  private async answerFor(token: string): Promise<Answer> {
    const key = keyOf(token);
    const cached = this.cache.get(key);
    if (cached && cached.until > Date.now()) return cached.answer;

    let answer: Answer;
    try {
      const user = await this.client.post<CurrentUser>('identity', '/internal/callers/resolve', {
        body: { token },
      });
      answer = { user };
    } catch (error) {
      // Only "not accepted" is remembered; Identity being down is not.
      if (!(error instanceof HttpException) || error.getStatus() !== 401) throw error;
      const body = error.getResponse() as { message?: string };
      answer = { error: typeof body.message === 'string' ? body.message : 'Unauthorized' };
    }

    const seconds = Number(process.env.CALLER_CACHE_SECONDS ?? 30);
    if (seconds > 0) {
      this.cache.set(key, { answer, until: Date.now() + seconds * 1000 });
      if (this.cache.size > 10_000) this.cache.delete(this.cache.keys().next().value!);
    }
    return answer;
  }
}

function bearerToken(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

/** The cache key: a hash, so login tokens aren't kept in memory as they are. */
function keyOf(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
