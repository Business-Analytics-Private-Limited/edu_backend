/**
 * UPGRADE an existing installation from the single database to one database per service
 * (ADR-0040). Run ONCE, on a copy first:
 *
 *   1. back up the old database (pg_dump eduplatform > before-split.sql)
 *   2. npm run db:setup && npm run db:migrate      creates and migrates eduplatform_<service>
 *                                                 (do NOT run db:seed: the rows come from step 3)
 *   3. node scripts/split-database.mjs             copies every row into its service's database
 *   4. start the services and check them; keep the old database until you are sure
 *
 * The old database must be at the last single-database version (migration
 * 20261203090000_attendance_module). Its name: SOURCE_DATABASE (default "eduplatform").
 * Needs DATABASE_ADMIN_URL (a superuser: checks between tables are switched off while copying,
 * because rows arrive in table order, not in the order the links need).
 *
 * How: for each table of each service database, the rows of the table with the same name in the
 * old database are copied, column by column where the names match. Values travel as text, so
 * dates, enums, arrays and JSON arrive exactly as they were. Rows already there are kept (safe to
 * run again). At the end it lists old tables that had rows but went nowhere.
 */
import { existsSync } from 'node:fs';
import pg from 'pg';
import { DATABASES, nameFor } from './databases.mjs';

if (existsSync('.env')) process.loadEnvFile('.env');

const adminUrl = process.env.DATABASE_ADMIN_URL;
if (!adminUrl) {
  console.error('DATABASE_ADMIN_URL is missing in .env (see .env.example).');
  process.exit(1);
}
const sourceName = process.env.SOURCE_DATABASE ?? 'eduplatform';
const baseName = process.env.TARGET_DATABASE ?? 'eduplatform';

/** Tables whose rows need more than a plain copy: the query that reads them from the old database. */
const SOURCE_QUERIES = {
  // A student document keeps a copy of its file's name, type and size (the Files service keeps
  // the file itself).
  student_documents: `SELECT d.*, f.original_name AS file_name, f.mime_type AS file_type,
      f.size_bytes AS file_size
    FROM student_documents d JOIN stored_files f ON f.id = d.file_id`,
};

/** Tables that are filled by the services themselves, never copied. */
const SKIP = new Set(['_prisma_migrations', 'outbox_events']);

function connect(database) {
  const url = new URL(adminUrl);
  url.pathname = `/${database}`;
  return new pg.Client({ connectionString: url.toString() });
}

async function tablesOf(client) {
  const { rows } = await client.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`,
  );
  return rows.map((r) => r.table_name);
}

/** Columns of a table with their exact types, e.g. { name: 'date', type: 'date' }. */
async function columnsOf(client, table) {
  const { rows } = await client.query(
    `SELECT a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type
     FROM pg_attribute a
     WHERE a.attrelid = $1::regclass AND a.attnum > 0 AND NOT a.attisdropped
     ORDER BY a.attnum`,
    [`public.${table}`],
  );
  return rows;
}

async function copyTable(source, target, table) {
  const query = SOURCE_QUERIES[table] ?? `SELECT * FROM "${table}"`;
  const probe = await source.query(`SELECT * FROM (${query}) s LIMIT 0`);
  const sourceColumns = new Set(probe.fields.map((f) => f.name));
  const columns = (await columnsOf(target, table)).filter((c) => sourceColumns.has(c.name));
  if (!columns.length) return 0;

  const list = columns.map((c) => `"${c.name}"`).join(', ');
  const { rows } = await source.query({
    text: `SELECT ${columns.map((c) => `"${c.name}"::text`).join(', ')} FROM (${query}) s`,
    rowMode: 'array',
  });
  const batch = 500;
  let copied = 0;
  for (let i = 0; i < rows.length; i += batch) {
    const chunk = rows.slice(i, i + batch);
    const values = [];
    const tuples = chunk.map((row) => {
      const cells = row.map((value, j) => {
        values.push(value);
        return `$${values.length}::${columns[j].type}`;
      });
      return `(${cells.join(', ')})`;
    });
    const result = await target.query(
      `INSERT INTO "${table}" (${list}) VALUES ${tuples.join(', ')} ON CONFLICT DO NOTHING`,
      values,
    );
    copied += result.rowCount ?? 0;
  }
  return copied;
}

const source = connect(sourceName);
await source.connect();
const sourceTables = new Set(await tablesOf(source));
const copiedTables = new Set();
try {
  for (const database of DATABASES) {
    const targetName = nameFor(baseName, database);
    const target = connect(targetName);
    await target.connect();
    console.log(`\n== ${database.service} (${targetName})`);
    try {
      await target.query('BEGIN');
      // Links between tables are checked by the old database already; rows come in name order.
      await target.query("SET LOCAL session_replication_role = 'replica'");
      for (const table of await tablesOf(target)) {
        if (SKIP.has(table) || !sourceTables.has(table)) continue;
        const copied = await copyTable(source, target, table);
        copiedTables.add(table);
        console.log(`  ${table.padEnd(36)} ${copied} rows`);
      }
      await target.query('COMMIT');
    } catch (error) {
      await target.query('ROLLBACK');
      throw error;
    } finally {
      await target.end();
    }
  }

  // Old tables with rows that no service took: worth a look before the old database goes.
  const left = [];
  for (const table of sourceTables) {
    if (SKIP.has(table) || copiedTables.has(table)) continue;
    const { rows } = await source.query(`SELECT count(*)::int AS n FROM "${table}"`);
    if (rows[0].n > 0) left.push(`${table} (${rows[0].n} rows)`);
  }
  console.log(
    left.length
      ? `\nNot copied (no service keeps these any more): ${left.join(', ')}`
      : '\nEvery table with rows was copied.',
  );
} finally {
  await source.end();
}
