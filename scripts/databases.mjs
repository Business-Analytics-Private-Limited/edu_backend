/**
 * THE DATABASES (ADR-0040): one per service that keeps data, each with its own Prisma schema and
 * migrations. Used by the db:* scripts and the end-to-end tests.
 *
 * A service's database is named after the main one: with DATABASE_URL …/eduplatform, the audit
 * service uses …/eduplatform_audit. (Same rule as databaseUrl() in libs/common.)
 */
export const DATABASES = [
  // The part of the old single backend not yet moved to its own service.
  { service: 'core', schema: 'prisma/schema.prisma', own: false },
  { service: 'tenant', schema: 'apps/tenant/prisma/schema.prisma', own: true, seed: true },
  { service: 'identity', schema: 'apps/identity/prisma/schema.prisma', own: true, seed: true },
  { service: 'academic', schema: 'apps/academic/prisma/schema.prisma', own: true },
  { service: 'students', schema: 'apps/students/prisma/schema.prisma', own: true },
  { service: 'evaluation', schema: 'apps/evaluation/prisma/schema.prisma', own: true },
  { service: 'audit', schema: 'apps/audit/prisma/schema.prisma', own: true },
  { service: 'files', schema: 'apps/files/prisma/schema.prisma', own: true },
];

/** A connection URL pointing at a service's database. */
export function urlFor(baseUrl, database) {
  const url = new URL(baseUrl);
  if (database.own) url.pathname = `${url.pathname.replace(/\/$/, '')}_${database.service}`;
  return url.toString();
}

/** The database's name for a base name, e.g. eduplatform → eduplatform_audit. */
export function nameFor(baseName, database) {
  return database.own ? `${baseName}_${database.service}` : baseName;
}

/** Environment to run Prisma on one service's database. */
export function prismaEnv(database, env = process.env) {
  const own = (setting) => env[`${database.service.toUpperCase()}_${setting}`];
  return {
    ...env,
    DATABASE_URL: own('DATABASE_URL') ?? urlFor(env.DATABASE_URL, database),
    DIRECT_DATABASE_URL: own('DIRECT_DATABASE_URL') ?? urlFor(env.DIRECT_DATABASE_URL, database),
  };
}
