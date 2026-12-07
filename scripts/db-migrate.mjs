/**
 * `npm run db:migrate`: applies every service's migrations to its own database.
 * `npm run db:generate`: rebuilds every service's Prisma client (also run by npm install).
 * `npm run db:seed`: adds what every installation needs (modules, the first super admin).
 */
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { DATABASES, prismaEnv } from './databases.mjs';

if (existsSync('.env')) process.loadEnvFile('.env');

const generateOnly = process.argv.includes('--generate');
const seed = process.argv.includes('--seed');

for (const database of DATABASES) {
  if (seed) {
    if (!database.seed) continue;
    console.log(`\n== ${database.service}`);
    execSync(`npx tsx apps/${database.service}/prisma/seed.ts`, {
      stdio: 'inherit',
      env: prismaEnv(database),
    });
  } else if (generateOnly) {
    // Generating needs no database, but Prisma wants the settings to exist.
    const env = {
      ...process.env,
      DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://localhost/unused',
      DIRECT_DATABASE_URL: process.env.DIRECT_DATABASE_URL ?? 'postgres://localhost/unused',
    };
    execSync(`npx prisma generate --schema ${database.schema}`, { stdio: 'inherit', env });
  } else {
    console.log(`\n== ${database.service}`);
    execSync(`npx prisma migrate deploy --schema ${database.schema}`, {
      stdio: 'inherit',
      env: prismaEnv(database),
    });
  }
}
