/**
 * Prepares your local PostgreSQL for this project.
 *
 *   npm run db:setup     creates the roles and the databases (safe to repeat)
 *   npm run db:reset     DELETES the development database and creates it again empty,
 *                     then migrates and seeds it (see package.json)
 *
 * Creates the development databases: "eduplatform" and one per service, e.g. "eduplatform_audit"
 * (ADR-0040). (Automated tests make their own temporary ones.)
 * Needs DATABASE_ADMIN_URL (a PostgreSQL superuser) in the .env file.
 */
import { readFileSync, existsSync } from 'node:fs';
import pg from 'pg';
import { DATABASES, nameFor } from './databases.mjs';

if (existsSync('.env')) process.loadEnvFile('.env');

const adminUrl = process.env.DATABASE_ADMIN_URL;
if (!adminUrl) {
  console.error('DATABASE_ADMIN_URL is missing in .env (see .env.example).');
  process.exit(1);
}

const reset = process.argv.includes('--reset');
const databases = DATABASES.map((database) => nameFor('eduplatform', database));

const client = new pg.Client({ connectionString: adminUrl });
await client.connect();
try {
  // 1. Roles
  await client.query(readFileSync('infra/database/roles.sql', 'utf8'));

  // 2. Databases, owned by edu_owner
  for (const name of databases) {
    if (reset) {
      await client.query(`drop database if exists ${name} with (force)`);
      console.log(`Deleted database "${name}"`);
    }
    const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [name]);
    if (!rowCount) {
      await client.query(`create database ${name} owner edu_owner`);
      console.log(`Created database "${name}"`);
    }
    await client.query(`grant connect on database ${name} to edu_app`);
  }
  console.log('Roles and databases are ready. Next: npm run db:migrate && npm run db:seed');
} finally {
  await client.end();
}
