/**
 * Unit tests of the row-security helpers and the database address of each service.
 */
import { databaseUrl, forAllOrganizations, forOrganization } from './organization-scope';

function client() {
  const db = { $executeRaw: jest.fn() };
  return {
    db,
    $transaction: jest.fn((work: (d: typeof db) => unknown, _options: unknown) => work(db)),
  };
}

describe('organization scope', () => {
  it('forOrganization says which organization asks, then runs the work', async () => {
    const c = client();
    await expect(forOrganization(c as never, 'org-1', async () => 'done')).resolves.toBe('done');
    const [sql, value] = c.db.$executeRaw.mock.calls[0];
    expect(sql.join('?')).toContain('app.organization_id');
    expect(value).toBe('org-1');
    expect(c.$transaction.mock.calls[0][1]).toEqual({ timeout: 5000, maxWait: 5000 });
  });

  it('allows a longer time for big jobs', async () => {
    const c = client();
    await forOrganization(c as never, 'org-1', async () => 1, { timeoutMs: 60_000 });
    expect(c.$transaction.mock.calls[0][1]).toEqual({ timeout: 60_000, maxWait: 5000 });
  });

  it('forAllOrganizations switches row security off for the transaction', async () => {
    const c = client();
    await forAllOrganizations(c as never, async () => 1, { timeoutMs: 9000 });
    expect(c.db.$executeRaw.mock.calls[0][0].join('?')).toContain('app.bypass_rls');
    expect(c.$transaction.mock.calls[0][1]).toEqual({ timeout: 9000, maxWait: 5000 });
    await forAllOrganizations(client() as never, async () => 1);
  });

  describe('databaseUrl', () => {
    const saved = { ...process.env };
    afterEach(() => (process.env = { ...saved }));

    it("adds the service's name to the database", () => {
      process.env.DATABASE_URL = 'postgres://u:p@h:5432/eduplatform';
      delete process.env.STUDENTS_DATABASE_URL;
      expect(databaseUrl('students')).toBe('postgres://u:p@h:5432/eduplatform_students');
    });

    it("uses the service's own setting when there is one", () => {
      process.env.STUDENTS_DATABASE_URL = 'postgres://elsewhere/db';
      expect(databaseUrl('students')).toBe('postgres://elsewhere/db');
    });

    it('needs the setting', () => {
      delete process.env.DIRECT_DATABASE_URL;
      delete process.env.AUDIT_DIRECT_DATABASE_URL;
      expect(() => databaseUrl('audit', 'DIRECT_DATABASE_URL')).toThrow('DIRECT_DATABASE_URL');
    });
  });
});
