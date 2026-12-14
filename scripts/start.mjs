/**
 * `npm run start` (after `npm run build`): starts every service and the gateway from dist/, in
 * one terminal. On a server each app runs on its own instead (docker-compose.yml):
 *   node dist/apps/<app>/src/main.js
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { ALL_APPS } from './services.mjs';

if (existsSync('.env')) process.loadEnvFile('.env');

const children = ALL_APPS.map((app) =>
  spawn('node', [`dist/apps/${app}/src/main.js`], { stdio: 'inherit', env: process.env }),
);
process.on('SIGINT', () => {
  for (const child of children) child.kill('SIGINT');
  process.exit(0);
});
