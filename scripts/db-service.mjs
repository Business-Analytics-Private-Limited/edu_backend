/**
 * Prisma commands for ONE service's database (ADR-0040: each service has its own schema and
 * migrations under apps/<service>/prisma/).
 *
 *   npm run db:migration -- students add_nickname    writes apps/students/prisma/migrations/<date>_add_nickname/
 *   npm run db:studio -- attendance                  opens Prisma Studio on eduplatform_attendance
 *
 * After writing a migration: add row security for a new table with organization_id (copy the
 * ROW SECURITY part of the service's first migration), then `npm run db:migrate`.
 */
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { DATABASES, prismaEnv } from './databases.mjs';

if (existsSync('.env')) process.loadEnvFile('.env');

const [command, service, name] = process.argv.slice(2);
const database = DATABASES.find((d) => d.service === service);
if (!database || !['migration', 'studio'].includes(command) || (command === 'migration' && !name)) {
  console.error('Use: npm run db:migration -- <service> <what_changed>');
  console.error('     npm run db:studio -- <service>');
  console.error(`Services: ${DATABASES.map((d) => d.service).join(', ')}`);
  process.exit(1);
}

const prisma =
  command === 'migration'
    ? `npx prisma migrate dev --create-only --schema ${database.schema} --name ${name}`
    : `npx prisma studio --schema ${database.schema}`;
execSync(prisma, { stdio: 'inherit', env: prismaEnv(database) });
