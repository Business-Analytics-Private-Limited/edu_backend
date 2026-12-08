/**
 * Gives the database roles their production passwords (deploy/docker-compose.prod.yml runs it
 * after `db-setup.mjs`, on every deploy, so it is safe to repeat).
 *
 * `db-setup.mjs` creates the roles edu_owner and edu_app with passwords equal to their names,
 * which is fine on a developer's machine only. On a server, set EDU_OWNER_PASSWORD and
 * EDU_APP_PASSWORD (deploy/.env); this script sets them. Changing a value in deploy/.env and
 * deploying again changes the password.
 * Needs DATABASE_ADMIN_URL (a PostgreSQL superuser).
 */
import { existsSync } from 'node:fs';
import pg from 'pg';

if (existsSync('.env')) process.loadEnvFile('.env');

const passwords = {
  edu_owner: process.env.EDU_OWNER_PASSWORD,
  edu_app: process.env.EDU_APP_PASSWORD,
};

const missing = Object.entries(passwords)
  .filter(([, value]) => !value || value.length < 16)
  .map(([role]) => role);
if (missing.length) {
  console.error(
    `Set EDU_OWNER_PASSWORD and EDU_APP_PASSWORD (16+ characters each). Missing or short: ${missing.join(', ')}`,
  );
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_ADMIN_URL });
await client.connect();
try {
  for (const [role, password] of Object.entries(passwords)) {
    // ALTER ROLE can't take a $1 parameter, so the password is quoted safely instead.
    await client.query(`alter role ${role} password ${client.escapeLiteral(password)}`);
    console.log(`Password set for role ${role}`);
  }
} finally {
  await client.end();
}
