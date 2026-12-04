/**
 * Unit tests of the gateway's login check: Identity is asked once per token (cached), a refused
 * token gives the reason, and logging out forgets the token at once.
 */
import { HttpException, UnauthorizedException } from '@nestjs/common';
import type { ServiceClient } from '@app/common/clients/service-client';
import { readContext } from '@app/common/context/caller-token';
import { fake, staff } from '@app/common/testing/fakes';
import { CallerContextService } from './caller-context.service';

const req = (authorization?: string) => ({ headers: { authorization } }) as never;

describe('CallerContextService', () => {
  beforeAll(() => (process.env.INTERNAL_SECRET = 'g'.repeat(40)));
  afterEach(() => delete process.env.CALLER_CACHE_SECONDS);

  it('signs who is calling, asking Identity once per token', async () => {
    const client = fake<ServiceClient>();
    const user = staff();
    client.post.mockResolvedValue(user);
    const callers = new CallerContextService(client);
    const headers = await callers.headersFor(req('Bearer abc'));
    expect(readContext(headers['x-edu-context'])).toEqual({ kind: 'user', user });
    await callers.headersFor(req('Bearer abc'));
    expect(client.post).toHaveBeenCalledTimes(1);
    expect(client.post).toHaveBeenCalledWith('identity', '/internal/callers/resolve', {
      body: { token: 'abc' },
    });

    callers.forget(req('Bearer abc'));
    await callers.headersFor(req('Bearer abc'));
    expect(client.post).toHaveBeenCalledTimes(2);
  });

  it('sends nothing without a bearer token', async () => {
    const callers = new CallerContextService(fake<ServiceClient>());
    await expect(callers.headersFor(req())).resolves.toEqual({});
    await expect(callers.headersFor(req('Basic x'))).resolves.toEqual({});
    await expect(callers.headersFor(req('Bearer   '))).resolves.toEqual({});
    callers.forget(req());
  });

  it("passes on Identity's reason for refusing a token", async () => {
    const client = fake<ServiceClient>();
    client.post.mockRejectedValueOnce(new UnauthorizedException('Your session has ended'));
    const callers = new CallerContextService(client);
    await expect(callers.headersFor(req('Bearer old'))).resolves.toEqual({
      'x-edu-auth-error': 'Your session has ended',
    });
    client.post.mockRejectedValueOnce(new HttpException({ statusCode: 401 }, 401));
    await expect(callers.headersFor(req('Bearer other'))).resolves.toEqual({
      'x-edu-auth-error': 'Unauthorized',
    });
  });

  it('fails when Identity is down, and can work without a cache', async () => {
    const client = fake<ServiceClient>();
    client.post.mockRejectedValueOnce(new Error('down'));
    const callers = new CallerContextService(client);
    await expect(callers.headersFor(req('Bearer x'))).rejects.toThrow('down');

    process.env.CALLER_CACHE_SECONDS = '0';
    client.post.mockResolvedValue(staff());
    await callers.headersFor(req('Bearer y'));
    await callers.headersFor(req('Bearer y'));
    expect(client.post).toHaveBeenCalledTimes(3);
  });
});
