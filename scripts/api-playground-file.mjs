/**
 * Makes the API playground as one .html file, to send to someone or open from disk:
 *
 *   node scripts/api-playground-file.mjs EduPlatform-API-playground.html
 *
 * It holds the page, its script and the recorded answers of docs/api. To also send requests from the
 * file to a backend on the same computer, that backend must allow pages opened from disk, whose
 * origin is "null": add ",null" to CORS_ORIGINS in .env. Only on a developer's own computer.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [target] = process.argv.slice(2);
if (!target) {
  console.error('Say where to write it: node scripts/api-playground-file.mjs <file.html>');
  process.exit(1);
}
const read = (name) => readFileSync(new URL(`../docs/api/${name}`, import.meta.url), 'utf8');

const data = read('playground-data.json').replaceAll('<', '\\u003c'); // no text may end the <script>
const scripts = `<script>self.playgroundData = ${data};</script>\n<script>\n${read('playground.js')}</script>`;
const page = read('playground.html');
const tag = '<script src="playground.js"></script>';
if (!page.includes(tag)) throw new Error(`playground.html has no ${tag}`);
writeFileSync(
  target,
  page.replace(tag, () => scripts),
);
console.log(`Written: ${target}`);
