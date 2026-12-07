/**
 * Unit tests of the list of services and their addresses.
 */
import { SERVICES, serviceUrl, servicePort } from './services';

describe('services', () => {
  const saved = { ...process.env };
  afterEach(() => (process.env = { ...saved }));

  it('has every service once, each on its own port', () => {
    expect(SERVICES.map((s) => s.name)).toEqual([
      'tenant',
      'identity',
      'academic',
      'students',
      'attendance',
      'evaluation',
      'files',
      'audit',
      'portal',
    ]);
    expect(new Set(SERVICES.map((s) => s.port)).size).toBe(SERVICES.length);
  });

  it("reads a service's address from its setting, else localhost", () => {
    delete process.env.AUDIT_URL;
    expect(serviceUrl('audit')).toBe('http://localhost:3108');
    expect(servicePort('audit')).toBe(3108);
    process.env.AUDIT_URL = 'https://audit.internal/';
    expect(serviceUrl('audit')).toBe('https://audit.internal');
    expect(servicePort('audit')).toBe(443);
    process.env.AUDIT_URL = 'http://audit.internal';
    expect(servicePort('audit')).toBe(80);
  });

  it('refuses an unknown service', () => {
    expect(() => serviceUrl('nope' as never)).toThrow('Unknown service');
  });
});
