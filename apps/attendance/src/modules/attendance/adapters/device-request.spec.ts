/**
 * Unit tests of calling a device's web address: addresses inside the server's own network are
 * refused (typed directly, in other spellings, or behind a name), and a real reply comes back.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { assertPublicUrl, isInsideAddress, requestDevice } from './device-request';
import { JsonRestAdapter } from './json-rest.adapter';
import { SoapWebApiAdapter } from './soap-webapi.adapter';

afterEach(() => delete process.env.BIOMETRIC_PRIVATE_URLS);

describe('assertPublicUrl', () => {
  it.each([
    'http://13.204.136.10:81/iclock/WEBAPIService.asmx',
    'https://logs.college.example/api',
    'http://[2606:4700::1111]/logs',
  ])('allows %s', (address) => expect(assertPublicUrl(address)).toBeInstanceOf(URL));

  it.each([
    'http://localhost:3102/internal',
    'http://identity:3102/internal',
    'http://app.localhost/',
    'http://localhost./',
    'http://127.0.0.1/',
    'http://2130706433/',
    'http://0x7f.1/',
    'http://10.0.0.5/',
    'http://172.18.0.3:5432/',
    'http://192.168.1.201/',
    'http://169.254.169.254/latest/meta-data',
    'http://[::1]/',
    'http://[::ffff:10.0.0.5]/',
    'http://[fd00::1]/',
  ])('refuses %s', (address) => expect(() => assertPublicUrl(address)).toThrow('public address'));

  it('refuses anything but http and https', () => {
    expect(() => assertPublicUrl('ftp://13.204.136.10/')).toThrow('http://');
    expect(() => assertPublicUrl('not an address')).toThrow('http://');
  });

  it('allows a private address when the server is set to', () => {
    process.env.BIOMETRIC_PRIVATE_URLS = 'on';
    expect(assertPublicUrl('http://192.168.1.201/').hostname).toBe('192.168.1.201');
  });

  it('knows the edges of the private ranges', () => {
    expect(isInsideAddress('172.15.255.255')).toBe(false);
    expect(isInsideAddress('172.31.255.255')).toBe(true);
    expect(isInsideAddress('172.32.0.0')).toBe(false);
  });
});

describe('requestDevice', () => {
  let server: Server;
  let port: number;
  const calls: { method?: string; url?: string; body: string }[] = [];
  beforeAll((done) => {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        calls.push({ method: req.method, url: req.url, body });
        if (req.url?.startsWith('/moved')) {
          res.writeHead(302, { location: 'http://169.254.169.254/' }).end();
        } else {
          res.end(JSON.stringify({ logs: [{ admNo: 'A101', punchTime: '2026-12-24 09:00:00' }] }));
        }
      });
    }).listen(0, '127.0.0.1', () => {
      port = (server.address() as AddressInfo).port;
      done();
    });
  });
  afterAll((done) => void server.close(done));
  const device = (path: string) => ({
    id: 'd1',
    serialNo: 'SN-1',
    protocol: 'JSON_REST',
    pullUrl: `http://127.0.0.1:${port}${path}`,
  });

  it('reads a device, and does not follow a redirect', async () => {
    process.env.BIOMETRIC_PRIVATE_URLS = 'on';
    const pull = await new JsonRestAdapter().pullLogs(device('/logs'), '2026-12-24', '2026-12-24');
    expect(pull).toMatchObject({ ok: true, httpStatus: 200 });
    expect(pull.punches[0].deviceUserId).toBe('A101');
    expect(calls.at(-1)).toMatchObject({ method: 'GET' });
    expect(calls.at(-1)?.url).toContain('serialNo=SN-1');

    const soap = await new SoapWebApiAdapter().pullLogs(
      device('/soap'),
      '2026-12-24',
      '2026-12-24',
    );
    expect(soap.httpStatus).toBe(200);
    expect(calls.at(-1)?.body).toContain('<SerialNumber>SN-1</SerialNumber>');

    const options = { method: 'GET' as const, headers: {}, timeoutMs: 5000 };
    expect((await requestDevice(device('/moved').pullUrl, options)).status).toBe(302);
  });

  it('never opens an address inside the network, also for a device saved earlier', async () => {
    const before = calls.length;
    for (const adapter of [new JsonRestAdapter(), new SoapWebApiAdapter()]) {
      const pull = await adapter.pullLogs(device('/logs'), '2026-12-24', '2026-12-24');
      expect(pull).toMatchObject({ ok: false, httpStatus: 0, punches: [] });
      expect(pull.message).toContain('public address');
    }
    expect(calls).toHaveLength(before);
  });
});
