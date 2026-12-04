// Types for databases.mjs, so the TypeScript tests can use it.
export interface DatabaseInfo {
  service: string;
  schema: string;
  own: boolean;
  /** Has apps/<service>/prisma/seed.ts. */
  seed?: boolean;
}
export const DATABASES: DatabaseInfo[];
export function urlFor(baseUrl: string, database: DatabaseInfo): string;
export function nameFor(baseName: string, database: DatabaseInfo): string;
export function prismaEnv(
  database: DatabaseInfo,
  env?: NodeJS.ProcessEnv,
): NodeJS.ProcessEnv & { DATABASE_URL: string; DIRECT_DATABASE_URL: string };
