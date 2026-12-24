/**
 * Unit tests of the whole gateway with stand-in services (small HTTP servers): routing by the
 * services' documents, the signed caller header, internal headers from outside dropped, logout,
 * the joined API document, the platform's health and the answers when a service is down.
 */
import type { INestApplication } from '@nestjs/common';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { readContext } from '@app/common/context/caller-token';
import { SERVICES } from '@app/common/services';
import { staff } from '@app/common/testing/fakes';
import { createApp } from './app';
import { joinDocuments } from './docs';
import { platformHealth } from './health';
import { requestIdOf } from './request-id';
import { RouteTableService } from './route-table.service';
import { forwardedHeaders } from './proxy';

/** What the stand-in services saw. */
const seen: { service: string; url: string; headers: IncomingMessage['headers']; body: string }[] =
  [];
const servers: Server[] = [];
let identityAnswer: { status: number; body: unknown } = { status: 200, body: staff() };
let studentsHealthy = true;

const DOCS: Record<string, unknown> = {
  students: {
    paths: { '/api/v1/students/{id}': { get: {} }, '/api/v1/students': { post: {} } },
    tags: [{ name: 'Students' }],
    components: { schemas: { StudentDto: {} } },
  },
  identity: {
    paths: {
      '/api/v1/auth/logout': { post: {} },
      '/api/v1/auth/change-password': { post: {} },
      '/api/v1/auth/two-factor/setup': { post: {} },
      '/api/v1/auth/two-factor/enable': { post: {} },
      '/api/v1/auth/two-factor/disable': { post: {} },
    },
    tags: [{ name: 'Login' }],
  },
};

function standIn(service: string): Promise<string> {
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const url = req.url ?? '';
      if (url === '/api/docs-json') {
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(JSON.stringify(DOCS[service] ?? { paths: {} }));
      }
      if (url === '/api/v1/health') {
        res.writeHead(service === 'students' && !studentsHealthy ? 503 : 200);
        return res.end('{}');
      }
      if (url === '/internal/callers/resolve') {
        res.writeHead(identityAnswer.status, { 'content-type': 'application/json' });
        return res.end(JSON.stringify(identityAnswer.body));
      }
      seen.push({ service, url, headers: req.headers, body });
      res.writeHead(200, { 'content-type': 'application/json', connection: 'close' });
      res.end(JSON.stringify({ service, url }));
    });
  });
  servers.push(server);
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () =>
      resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`),
    ),
  );
}

describe('gateway', () => {
  let app: INestApplication;
  let http: Parameters<typeof request>[0];

  beforeAll(async () => {
    process.env.INTERNAL_SECRET = 'w'.repeat(40);
    process.env.CALLER_CACHE_SECONDS = '0';
    for (const info of SERVICES) process.env[info.urlSetting] = await standIn(info.name);
    app = await createApp({ logger: false });
    await app.init();
    http = app.getHttpServer();
  });

  afterAll(async () => {
    await app.close();
    for (const server of servers) server.close();
  });

  beforeEach(() => {
    seen.length = 0;
    identityAnswer = { status: 200, body: staff() };
    studentsHealthy = true;
  });

  it('sends a request to the service that answers it, as the logged-in person', async () => {
    const res = await request(http)
      .get('/api/v1/students/abc?x=1')
      .set('authorization', 'Bearer token-1')
      .set('x-edu-context', 'forged')
      .expect(200);
    expect(res.body).toEqual({ service: 'students', url: '/api/v1/students/abc?x=1' });
    expect(res.headers['x-request-id']).toBeTruthy();
    const context = readContext(String(seen[0].headers['x-edu-context']));
    expect(context).toMatchObject({ kind: 'user', user: { id: staff().id } });
  });

  it('passes the body on', async () => {
    await request(http).post('/api/v1/students').send({ fullName: 'Ravi' }).expect(200);
    expect(JSON.parse(seen[0].body)).toEqual({ fullName: 'Ravi' });
    expect(seen[0].headers['x-edu-context']).toBeUndefined();
  });

  it('passes on why a token was refused, and forgets a token on logout', async () => {
    identityAnswer = { status: 401, body: { statusCode: 401, message: 'Your session has ended' } };
    await request(http).get('/api/v1/students/abc').set('authorization', 'Bearer old').expect(200);
    expect(seen[0].headers['x-edu-auth-error']).toBe('Your session has ended');
    await request(http).post('/api/v1/auth/logout').set('authorization', 'Bearer old').expect(200);
  });

  it.each([
    '/api/v1/auth/change-password',
    '/api/v1/auth/two-factor/setup',
    '/api/v1/auth/two-factor/enable',
    '/api/v1/auth/two-factor/disable',
  ])('asks Identity again after %s, even within the cache time', async (path) => {
    process.env.CALLER_CACHE_SECONDS = '30';
    const mustChange = async () => {
      await request(http)
        .get('/api/v1/students/7')
        .set('authorization', `Bearer ${path}`)
        .expect(200);
      const { user } = readContext(String(seen.at(-1)!.headers['x-edu-context'])) as {
        user: { mustChangePassword: boolean };
      };
      return user.mustChangePassword;
    };
    identityAnswer = { status: 200, body: staff([], { mustChangePassword: true }) };
    expect(await mustChange()).toBe(true);
    identityAnswer = { status: 200, body: staff([], { mustChangePassword: false }) };
    expect(await mustChange()).toBe(true); // still within the cache time
    await request(http).post(path).set('authorization', `Bearer ${path}`).expect(200);
    expect(await mustChange()).toBe(false);
    process.env.CALLER_CACHE_SECONDS = '0';
  });

  it('answers 503 when the login check is not available', async () => {
    identityAnswer = { status: 500, body: { statusCode: 500, message: 'boom' } };
    await request(http).get('/api/v1/students/abc').set('authorization', 'Bearer t').expect(503);
  });

  it('answers 404 for a route no service has', async () => {
    const res = await request(http).get('/api/v1/nothing').expect(404);
    expect(res.body.message).toBe('Cannot GET /api/v1/nothing');
  });

  it('joins every service document at /api/docs-json', async () => {
    const res = await request(http).get('/api/docs-json').expect(200);
    expect(Object.keys(res.body.paths)).toEqual(
      expect.arrayContaining(['/api/v1/students/{id}', '/api/v1/auth/logout']),
    );
    expect(res.body.tags.map((t: { name: string }) => t.name)).toEqual(['Login', 'Students']);
  });

  it('serves the API playground and nothing else of its folder', async () => {
    const page = await request(http).get('/api/playground').expect(200);
    expect(page.headers['content-type']).toContain('text/html');
    expect(page.text).toContain('playground.js');
    await request(http).get('/api/playground.js').expect(200);
    const data = await request(http).get('/api/playground-data.json').expect(200);
    expect(data.body.flows.length).toBeGreaterThan(0);
    await request(http).get('/api/playground/samples.json').expect(404);
    await request(http).post('/api/playground').expect(404);
  });

  it("answers the whole backend's health", async () => {
    const ok = await request(http).get('/api/v1/health').expect(200);
    expect(ok.body.status).toBe('ok');
    expect(Object.keys(ok.body.services)).toHaveLength(SERVICES.length);
    studentsHealthy = false;
    const down = await request(http).get('/api/v1/health').expect(503);
    expect(down.body).toMatchObject({ status: 'degraded', database: 'down' });
    expect(down.body.services.students).toBe('down');
  });

  it('answers 503 when the service does not answer', async () => {
    const routes = app.get(RouteTableService);
    await routes.refresh();
    const students = servers[SERVICES.findIndex((s) => s.name === 'students')];
    const url = process.env.STUDENTS_URL;
    process.env.STUDENTS_URL = 'http://127.0.0.1:1';
    const res = await request(http).get('/api/v1/students/abc').expect(503);
    expect(res.body.message).toBe('The service is not available; try again');
    process.env.STUDENTS_URL = url;
    expect(students.listening).toBe(true);
  });
});

describe('gateway helpers', () => {
  it('keeps a good request id and makes one otherwise', () => {
    expect(requestIdOf({ headers: { 'x-request-id': 'abc-12345' } } as never)).toBe('abc-12345');
    expect(requestIdOf({ headers: { 'x-request-id': 'bad id!' } } as never)).toMatch(
      /^[0-9a-f-]{36}$/,
    );
    expect(requestIdOf({ headers: {} } as never)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("adds the visitor's address and drops internal and hop-by-hop headers", () => {
    const headers = forwardedHeaders(
      {
        headers: {
          host: 'api',
          'x-edu-context': 'forged',
          'x-forwarded-for': '1.1.1.1',
          accept: 'application/json',
          missing: undefined,
        },
      } as never,
      { target: 'http://x', clientIp: '2.2.2.2', headers: { 'x-request-id': 'r' } },
    );
    expect(headers).toEqual({
      accept: 'application/json',
      'x-forwarded-for': '1.1.1.1, 2.2.2.2',
      'x-request-id': 'r',
    });
    expect(
      forwardedHeaders({ headers: {} } as never, { target: 'x', clientIp: '3.3.3.3', headers: {} }),
    ).toEqual({ 'x-forwarded-for': '3.3.3.3' });
    expect(
      forwardedHeaders({ headers: {} } as never, { target: 'x', clientIp: undefined, headers: {} }),
    ).toEqual({});
  });

  it('joins documents even when parts are missing', () => {
    const doc = joinDocuments(new Map([['audit', {}]]), 'https://api.example.com');
    expect(doc.servers).toEqual([{ url: 'https://api.example.com', description: 'This server' }]);
    expect(doc.paths).toEqual({});
  });

  it('counts a service that does not answer as down', async () => {
    const health = await platformHealth(async (name) => (name === 'audit' ? 'down' : 'ok'));
    expect(health.status).toBe('degraded');
    expect(health.services.audit).toBe('down');
  });
});

describe('RouteTableService', () => {
  it('reads the documents again for an unknown path, at most every few seconds', async () => {
    const routes = new RouteTableService();
    routes.services = ['students'];
    routes.refreshEveryMs = 0;
    routes.fetcher = jest
      .fn()
      .mockRejectedValueOnce(new Error('not up yet'))
      .mockResolvedValue({ paths: { '/api/v1/students': { get: {} } } });
    await routes.refresh();
    expect(await routes.find('GET', '/api/v1/students')).toMatchObject({ service: 'students' });
    routes.refreshEveryMs = 60_000;
    expect(await routes.find('GET', '/api/v1/other')).toBeUndefined();
    expect(routes.fetcher).toHaveBeenCalledTimes(2);
  });

  it('asks a service that started after the gateway again before showing the documentation', async () => {
    const routes = new RouteTableService();
    routes.services = ['students'];
    routes.refreshEveryMs = 0;
    routes.fetcher = jest
      .fn()
      .mockRejectedValueOnce(new Error('not up yet'))
      .mockResolvedValue({ paths: { '/api/v1/students': { get: {} } } });
    await routes.refresh();
    expect(routes.documents.size).toBe(0);
    expect([...(await routes.currentDocuments()).keys()]).toEqual(['students']);
    // Once every service answered, the documentation needs no new read.
    await routes.currentDocuments();
    expect(routes.fetcher).toHaveBeenCalledTimes(2);
  });
});
