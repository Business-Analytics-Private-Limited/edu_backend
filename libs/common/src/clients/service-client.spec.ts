/**
 * Unit tests of ServiceClient: the address, the signed caller header, query strings, bodies,
 * and errors passed on with the other service's status.
 */
import { HttpException, ServiceUnavailableException } from '@nestjs/common';
import { readContext } from '../context/caller-token';
import { requestContextMiddleware } from '../context/request-context';
import { staff } from '../testing/fakes';
import { ServiceClient } from './service-client';

describe('ServiceClient', () => {
  const fetchMock = jest.fn();
  beforeAll(() => {
    process.env.INTERNAL_SECRET = 's'.repeat(40);
    process.env.STUDENTS_URL = 'http://students.test/';
    global.fetch = fetchMock as never;
  });
  beforeEach(() => fetchMock.mockReset());

  const answer = (body: string, status = 200) => new Response(body, { status });

  it('calls the service for a person, with query and body', async () => {
    fetchMock.mockResolvedValue(answer('{"ok":true}'));
    const user = staff();
    const result = await new ServiceClient().post('students', '/internal/x', {
      as: user,
      query: { ids: ['a', 'b'], page: 2, none: undefined, nothing: null },
      body: { a: 1 },
    });
    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('http://students.test/internal/x?ids=a&ids=b&page=2');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"a":1}');
    expect(init.headers['content-type']).toBe('application/json');
    expect(readContext(init.headers['x-edu-context'])).toEqual({ kind: 'user', user });
  });

  it('calls as itself without a person, with the request id', async () => {
    fetchMock.mockResolvedValue(answer(''));
    let done: Promise<unknown> = Promise.resolve();
    requestContextMiddleware({ headers: { 'x-request-id': 'r-9' } } as never, {} as never, () => {
      done = new ServiceClient().get('students', '/internal/y');
    });
    await expect(done).resolves.toBeUndefined();
    const init = fetchMock.mock.calls[0][1];
    expect(init.headers['x-request-id']).toBe('r-9');
    expect(readContext(init.headers['x-edu-context']).kind).toBe('service');
    expect(init.body).toBeUndefined();
  });

  it('gives text that is not JSON as text', async () => {
    fetchMock.mockResolvedValue(answer('plain'));
    await expect(new ServiceClient().put('students', '/x')).resolves.toBe('plain');
    fetchMock.mockImplementation(async () => answer('{}'));
    await new ServiceClient().patch('students', '/x');
    await new ServiceClient().delete('students', '/x');
    expect(fetchMock.mock.calls.map((c) => c[1].method)).toEqual(['PUT', 'PATCH', 'DELETE']);
  });

  it("passes on the other service's error", async () => {
    fetchMock.mockResolvedValue(answer('{"statusCode":404,"message":"Student not found"}', 404));
    const error = (await new ServiceClient()
      .get('students', '/x')
      .catch((e: unknown) => e)) as HttpException;
    expect(error).toBeInstanceOf(HttpException);
    expect(error.getStatus()).toBe(404);
    expect(error.getResponse()).toEqual({ statusCode: 404, message: 'Student not found' });

    fetchMock.mockResolvedValue(answer('Bad gateway', 502));
    const text = (await new ServiceClient()
      .get('students', '/x')
      .catch((e: unknown) => e)) as HttpException;
    expect(text.getResponse()).toEqual({ statusCode: 502, message: 'Bad gateway' });

    fetchMock.mockResolvedValue(answer('', 500));
    const empty = (await new ServiceClient()
      .get('students', '/x')
      .catch((e: unknown) => e)) as HttpException;
    expect(empty.getResponse()).toEqual({ statusCode: 500, message: 'Error' });
  });

  it('answers 503 when the service is not reachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(new ServiceClient().get('students', '/x')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
