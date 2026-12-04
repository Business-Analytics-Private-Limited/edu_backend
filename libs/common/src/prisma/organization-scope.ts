/**
 * The two ways to reach organization data, shared by every service's PrismaService
 * (ADR-0015, ADR-0040). Each service has its own database and generated Prisma client, but the
 * rule is the same everywhere:
 *
 *   prisma.forOrganization(organizationId, (db) => …)   only that organization's rows
 *   prisma.forAllOrganizations((db) => …)                every row: super admin, login, devices
 *
 * PostgreSQL row security (each service's first migration) hides other organizations' rows, so
 * a forgotten filter returns nothing instead of another organization's data.
 */

/** The part of a Prisma client these helpers need. */
interface TransactionalClient<Tx> {
  $transaction<T>(
    work: (db: Tx) => Promise<T>,
    options?: { timeout?: number; maxWait?: number },
  ): Promise<T>;
}

interface RawExecutor {
  $executeRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<number>;
}

export function forOrganization<Tx extends RawExecutor, T>(
  client: TransactionalClient<Tx>,
  organizationId: string,
  work: (db: Tx) => Promise<T>,
  options: { timeoutMs?: number } = {},
): Promise<T> {
  return client.$transaction(
    async (db) => {
      // "true" = the setting lasts until the end of this transaction only.
      await db.$executeRaw`select set_config('app.organization_id', ${organizationId}, true)`;
      return work(db);
    },
    { timeout: options.timeoutMs ?? 5000, maxWait: 5000 },
  );
}

export function forAllOrganizations<Tx extends RawExecutor, T>(
  client: TransactionalClient<Tx>,
  work: (db: Tx) => Promise<T>,
  options: { timeoutMs?: number } = {},
): Promise<T> {
  return client.$transaction(
    async (db) => {
      await db.$executeRaw`select set_config('app.bypass_rls', 'on', true)`;
      return work(db);
    },
    { timeout: options.timeoutMs ?? 5000, maxWait: 5000 },
  );
}

/**
 * The database address of a service. Each service has its own database, named after the main
 * one: DATABASE_URL …/eduplatform → …/eduplatform_students. A service's own setting
 * (STUDENTS_DATABASE_URL) wins, e.g. on a server where it lives on another database server.
 */
export function databaseUrl(service: string, setting = 'DATABASE_URL'): string {
  const own = process.env[`${service.toUpperCase()}_${setting}`];
  if (own) return own;
  const base = process.env[setting];
  if (!base) throw new Error(`${setting} is missing (see .env.example)`);
  const url = new URL(base);
  url.pathname = `${url.pathname.replace(/\/$/, '')}_${service}`;
  return url.toString();
}
