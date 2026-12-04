/**
 * Runs once before all end-to-end tests:
 *   1. creates NEW, empty databases just for this test run: eduplatform_test_1759123456789 and
 *      one per service (…_audit, …), see scripts/databases.mjs,
 *   2. applies every service's migrations and runs the seed (modules + the test super admin),
 *   3. tells the tests to use them (TEST_DATABASE_NAME).
 * global-teardown.ts deletes them afterwards. Existing databases are never touched.
 *
 * Needs DATABASE_ADMIN_URL in .env (a PostgreSQL superuser, only for creating the databases).
 */
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { Client } from 'pg';
import { testDatabaseUrls } from './setup-env';

export default async function globalSetup() {
  const adminUrl = process.env.DATABASE_ADMIN_URL;
  if (!adminUrl) throw new Error('DATABASE_ADMIN_URL is missing in .env (see .env.example)');
  const { DATABASES, nameFor, prismaEnv } = await import('../scripts/databases.mjs');

  const name = `eduplatform_test_${Date.now()}`;
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    for (const database of DATABASES) {
      const dbName = nameFor(name, database);
      await admin.query(`create database ${dbName} owner edu_owner`);
      await admin.query(`grant connect on database ${dbName} to edu_app`);
    }
  } finally {
    await admin.end();
  }

  process.env.TEST_DATABASE_NAME = name; // read by setup-env.ts in the test workers
  const env = { ...process.env, ...testDatabaseUrls(name) };
  const cwd = join(__dirname, '..');
  for (const database of DATABASES) {
    execSync(`npx prisma migrate deploy --schema ${database.schema}`, {
      cwd,
      env: prismaEnv(database, env),
      stdio: 'ignore',
    });
  }
  for (const database of DATABASES.filter((d) => d.seed)) {
    execSync(`npx tsx apps/${database.service}/prisma/seed.ts`, {
      cwd,
      env: prismaEnv(database, env),
      stdio: 'ignore',
    });
  }

  // The test super admin's seeded password counts as already changed (ADR-0028), so every test
  // file can log in with it. Real accounts must change a seeded password at the first login.
  const identity = DATABASES.find((d) => d.service === 'identity')!;
  const testDb = new Client({ connectionString: prismaEnv(identity, env).DIRECT_DATABASE_URL });
  await testDb.connect();
  try {
    await testDb.query('UPDATE super_admins SET must_change_password = false');
  } finally {
    await testDb.end();
  }
}
