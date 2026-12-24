/**
 * Unit tests of CallerGuard (who is calling, from the gateway's signed header) and of the
 * throttler that leaves internal calls alone.
 */
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { signServiceContext, signUserContext } from '../context/caller-token';
import type { AccessRule } from '../decorators/access.decorators';
import { staff } from '../testing/fakes';
import { CallerGuard } from './caller.guard';
import { SERVICE_GUARDS, VisitorThrottlerGuard } from './service-guards';

function contextFor(headers: Record<string, string>, rule?: AccessRule) {
  const request: Record<string, unknown> = { headers };
  const reflector = { getAllAndOverride: () => rule } as unknown as Reflector;
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => null,
    getClass: () => null,
  } as unknown as ExecutionContext;
  return { guard: new CallerGuard(reflector), context, request };
}

describe('CallerGuard', () => {
  beforeAll(() => (process.env.INTERNAL_SECRET = 'i'.repeat(40)));

  it('takes the person from the header', () => {
    const user = staff();
    const { guard, context, request } = contextFor({ 'x-edu-context': signUserContext(user) });
    expect(guard.canActivate(context)).toBe(true);
    expect(request.user).toEqual(user);
  });

  it('takes a calling service from the header', () => {
    const { guard, context, request } = contextFor({
      'x-edu-context': signServiceContext('audit'),
    });
    expect(guard.canActivate(context)).toBe(true);
    expect(request.service).toBe('audit');
  });

  it('refuses a bad header, except on public endpoints', () => {
    const bad = contextFor({ 'x-edu-context': 'nonsense' });
    expect(() => bad.guard.canActivate(bad.context)).toThrow(UnauthorizedException);
    const open = contextFor({ 'x-edu-context': 'nonsense' }, { kind: 'public' });
    expect(open.guard.canActivate(open.context)).toBe(true);
  });

  it("refuses no header with the gateway's reason, except on public endpoints", () => {
    const none = contextFor({ 'x-edu-auth-error': 'Your session has ended' });
    expect(() => none.guard.canActivate(none.context)).toThrow('Your session has ended');
    const plain = contextFor({});
    expect(() => plain.guard.canActivate(plain.context)).toThrow(UnauthorizedException);
    const open = contextFor({}, { kind: 'public' });
    expect(open.guard.canActivate(open.context)).toBe(true);
  });
});

describe('VisitorThrottlerGuard', () => {
  it('never limits internal calls between services', async () => {
    const guard = Object.create(VisitorThrottlerGuard.prototype) as VisitorThrottlerGuard;
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ originalUrl: '/internal/events' }) }),
    } as unknown as ExecutionContext;
    await expect(
      (guard as unknown as { shouldSkip(c: ExecutionContext): Promise<boolean> }).shouldSkip(
        context,
      ),
    ).resolves.toBe(true);
    expect(SERVICE_GUARDS).toHaveLength(3);
  });

  it('counts per logged-in person, and per address without a login or with a forged token', async () => {
    const guard = Object.create(VisitorThrottlerGuard.prototype) as unknown as {
      getTracker(request: unknown): Promise<string>;
    };
    const tracker = (context?: string) =>
      guard.getTracker({ ip: '192.0.2.1', headers: { 'x-edu-context': context } });
    const user = staff();
    await expect(tracker(signUserContext(user))).resolves.toBe(`user:${user.id}`);
    await expect(tracker()).resolves.toBe('192.0.2.1');
    await expect(tracker('forged')).resolves.toBe('192.0.2.1');
    await expect(tracker(signServiceContext('audit'))).resolves.toBe('192.0.2.1');
  });

  it('says in plain words what to do when there were too many requests', async () => {
    const guard = Object.create(VisitorThrottlerGuard.prototype) as unknown as {
      throwThrottlingException(): Promise<void>;
    };
    await expect(guard.throwThrottlingException()).rejects.toMatchObject({
      status: 429,
      message: 'Too many requests in a short time. Wait a minute and try again.',
    });
  });
});
