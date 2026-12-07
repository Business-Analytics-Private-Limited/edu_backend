/**
 * THE AUDIT LOG IS MANDATORY (ADR-0027), checked in every service by its audit-coverage.spec.ts.
 * The check reads the source code: every method under the service's src/modules that changes data
 * (db.<table>.create / update / upsert / delete ...) must also write an audit entry
 * (this.audit.log, or a helper that calls it).
 *
 * If the check fails for your new method: add `await this.audit.log(db, actor, { ... })` in the
 * same transaction as the change. Only a HELPER called by a method which already logs (or a call
 * from another service, which logs on its side) may go on the service's list, with the reason.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const WRITE =
  /\b(db|tx|this\.prisma)\.\w+\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\(/;
const LOGS = /audit\.log\(|this\.recordLogin\(/;
/** Where a method (2-space indented) or an exported function starts. */
const METHOD_START =
  /\n(?= {2}(?:(?:private|public|protected|async) )*\w+\(|export (?:async )?function )/;
const NAME = /^\s*(?:export )?(?:(?:private|public|protected|async) )*(?:function )?(\w+)\(/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'dto' ? [] : sourceFiles(path);
    return name.endsWith('.ts') && !name.endsWith('.spec.ts') ? [path] : [];
  });
}

/** Every "file :: method" under `modulesDir` that changes data, and whether it logs. */
export function writingMethods(modulesDir: string): { key: string; logs: boolean }[] {
  return sourceFiles(modulesDir).flatMap((file) => {
    const shortName = relative(modulesDir, file).replace(/\\/g, '/');
    return readFileSync(file, 'utf8')
      .split(METHOD_START)
      .filter((part) => WRITE.test(part))
      .map((part) => ({
        key: `${shortName} :: ${NAME.exec(part)?.[1] ?? '?'}`,
        logs: LOGS.test(part),
      }));
  });
}

/**
 * Defines the three Jest tests of a service:
 *   describeAuditCoverage(join(__dirname, '..'), { 'file.ts :: method': 'why', … }, 10)
 */
export function describeAuditCoverage(
  modulesDir: string,
  allowed: Record<string, string>,
  atLeast: number,
): void {
  describe('The audit log is mandatory', () => {
    const methods = writingMethods(modulesDir);

    it('finds the methods that change data', () => {
      expect(methods.length).toBeGreaterThanOrEqual(atLeast);
    });

    it('every method that changes data writes an audit entry', () => {
      const missing = methods.filter((m) => !m.logs && !(m.key in allowed)).map((m) => m.key);
      expect(missing).toEqual([]);
    });

    it('the list of exceptions has no stale entries', () => {
      const found = new Set(methods.map((m) => m.key));
      expect(Object.keys(allowed).filter((key) => !found.has(key))).toEqual([]);
    });
  });
}
