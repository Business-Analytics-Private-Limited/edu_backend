/**
 * `npm run dev`: starts every service and the gateway on your machine, without Docker, each
 * restarting when you save a file. Their logs are shown together, each line starting with the
 * app's name. Stop everything with Ctrl+C.
 *
 * Needs your local PostgreSQL (see README.md). With Docker, use `docker compose up` instead.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { ALL_APPS } from './services.mjs';

if (existsSync('.env')) process.loadEnvFile('.env');

const children = ALL_APPS.map((app) => {
  const child = spawn('npx', ['nest', 'start', app, '--watch', '--preserveWatchOutput'], {
    shell: true,
    env: process.env,
  });
  const prefix = `[${app}]`.padEnd(13);
  const print = (stream) => (chunk) =>
    chunk
      .toString()
      .split('\n')
      .filter(Boolean)
      .forEach((line) => stream.write(`${prefix}${line}\n`));
  child.stdout.on('data', print(process.stdout));
  child.stderr.on('data', print(process.stderr));
  return child;
});

process.on('SIGINT', () => {
  for (const child of children) child.kill('SIGINT');
  process.exit(0);
});
