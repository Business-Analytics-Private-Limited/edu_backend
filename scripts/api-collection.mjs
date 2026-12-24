/**
 * Builds the API reference in docs/api from the gateway's merged OpenAPI document, the
 * controllers (who may call each endpoint, and its one-line description) and the samples that
 * scripts/api-samples.mjs recorded:
 *
 *   docs/api/openapi.json                     OpenAPI 3 (Swagger) with summaries, permissions and
 *                                             real request / response examples
 *   docs/api/EduPlatform.postman_collection.json   Postman collection (v2.1), one folder per area,
 *                                             with the samples saved as example responses
 *   docs/api/README.md                        every endpoint, who may call it, and a sample answer
 *   docs/api/playground-data.json             the same for the playground (playground.html)
 *
 * The reference, the Postman folders and the playground follow the flows of api-flows.mjs.
 *
 * Run with the stack up (it reads http://localhost:3000/api/docs-json, or API_URL):
 *   node scripts/api-collection.mjs
 */
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { FLOWS } from './api-flows.mjs';

const API = process.env.API_URL ?? 'http://localhost:3000';
const OUT = 'docs/api';
const samples = JSON.parse(readFileSync(`${OUT}/samples.json`, 'utf8'));
/** One line per endpoint, "METHOD /path|What it does" (scripts/api-summaries.txt). */
const summaries = new Map(
  readFileSync('scripts/api-summaries.txt', 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('|')),
);

// --- 1. Who may call each endpoint, from the controllers ---------------------------------------
function controllerFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return controllerFiles(path);
    return name.endsWith('.controller.ts') ? [path] : [];
  });
}

const ACCESS = {
  Public: 'Anyone (no login)',
  LoggedIn: 'Any logged-in user',
  SuperAdminOnly: 'Platform super admin',
  OrganizationUser: 'Any staff user of the organization',
  PortalUser: 'Parent or student (portal login)',
};

/** "METHOD /path" -> { access, permission, summary } */
const routeInfo = new Map();
for (const file of controllerFiles('apps')) {
  const source = readFileSync(file, 'utf8');
  const service = file.split('/')[1];
  // A file may hold more than one controller: each with the decorators right above it.
  const classes = [
    ...source.matchAll(/((?:@\w+\((?:[^()]|\([^)]*\))*\)\s*\n)+)export class \w+Controller/g),
  ];
  classes.forEach((cls, i) => {
    const decorators = cls[1];
    const prefixMatch = decorators.match(/@Controller\((?:'([^']*)')?[^)]*\)/);
    const prefix = prefixMatch?.[1] ?? '';
    const neutral = /VERSION_NEUTRAL/.test(prefixMatch?.[0] ?? '');
    const classAccess = accessIn(decorators);
    const body = source.slice(cls.index + cls[0].length, classes[i + 1]?.index ?? source.length);
    const methodRe = /@(Get|Post|Put|Patch|Delete)\((?:'([^']*)')?\)/g;
    let match;
    while ((match = methodRe.exec(body))) {
      // The decorators and comment of this method: back to the end of the previous member.
      const before = body.slice(0, match.index);
      const start = Math.max(before.lastIndexOf('\n  }\n'), before.lastIndexOf(') {}\n'), 0);
      const after = body
        .slice(match.index, match.index + 600)
        .split(/\n {2}(?:async )?[a-zA-Z]+\(/)[0];
      const block = body.slice(start, match.index) + after;
      const docs = [...block.matchAll(/\/\*\*([\s\S]*?)\*\//g)].at(-1)?.[1];
      const line = [...block.matchAll(/\n {2}\/\/ (.+)/g)].map((m) => m[1]).join(' ');
      // Section dividers ("--- Students ---") and notes about route order are not descriptions.
      const summary = [docs ?? '', line]
        .join('\n')
        .split('\n')
        .map((l) => l.replace(/^\s*\*\s?/, '').trim())
        .filter((l) => l && !l.startsWith('@') && !l.startsWith('---') && !l.startsWith('Before '))
        .join(' ')
        .trim();
      const name = body.slice(match.index).match(/\n {2}(?:async )?(\w+)\(/)?.[1];
      const path = [prefix, match[2] ?? '']
        .filter(Boolean)
        .join('/')
        .replace(/:(\w+)/g, '{$1}');
      const full = (neutral ? `/${path}` : `/api/v1/${path}`).replace(/\/$/, '');
      const access = accessIn(block) ?? classAccess;
      routeInfo.set(`${match[1].toUpperCase()} ${full}`, {
        service,
        ...access,
        name,
        comment: summary,
      });
    }
  });
}

function accessIn(text) {
  const permission = text.match(/@RequirePermission\('([^']+)'\)/)?.[1];
  if (permission) return { access: `Permission \`${permission}\``, permission };
  for (const [decorator, label] of Object.entries(ACCESS)) {
    if (new RegExp(`@${decorator}\\(\\)`).test(text)) return { access: label };
  }
  return undefined;
}

/** "listImports" -> "List imports". */
function sentence(name = '') {
  const words = name
    .replace(/([A-Z])/g, ' $1')
    .toLowerCase()
    .trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// --- 2. The OpenAPI document ---------------------------------------------------------------------
const spec = await (await fetch(`${API}/api/docs-json`)).json();
const operations = [];
for (const [path, item] of Object.entries(spec.paths)) {
  for (const [method, op] of Object.entries(item)) {
    operations.push({ key: `${method.toUpperCase()} ${path}`, method, path, op });
  }
}

// Areas in the order a new reader meets them; any new tag goes at the end.
const PREFERRED = [
  'Login',
  'Super admin',
  'Super admin: predefined roles',
  'Organization',
  'Organization: users',
  'Organization: roles',
  'Organization: audit log',
  'Academic',
  'Students',
  'Students: documents',
  'Attendance',
  'Attendance setup',
  'Attendance: staff and leave',
  'Attendance: devices, imports, alerts',
  'Attendance: device API',
  'Evaluation',
  'Evaluation: public exams',
  'Evaluation: progress reports',
  'Portal',
];
const tagOrder = [...PREFERRED];
for (const { op } of operations)
  for (const t of op.tags ?? []) if (!tagOrder.includes(t)) tagOrder.push(t);
for (const t of PREFERRED) {
  if (!operations.some((o) => o.op.tags?.includes(t))) tagOrder.splice(tagOrder.indexOf(t), 1);
}

// Every endpoint is in at least one flow, so none is forgotten in the reference.
const byKey = new Map(operations.map((o) => [o.key, o]));
const inFlows = FLOWS.flatMap((f) => [...f.steps, ...f.also]);
const flowProblems = [
  ...operations.filter((o) => !inFlows.includes(o.key)).map((o) => `${o.key} is in no flow`),
  ...inFlows.filter((key) => !byKey.has(key)).map((key) => `${key} doesn't exist`),
];
if (flowProblems.length) {
  console.error(`Correct scripts/api-flows.mjs:\n  ${flowProblems.join('\n  ')}`);
  process.exit(1);
}

/** The controller's facts for a route (device routes are served without /api/v1 inside). */
function infoOf(key) {
  return routeInfo.get(key) ?? routeInfo.get(key.replace(' /api/v1/', ' /'));
}

const missingInfo = [];
for (const { key, path, op } of operations) {
  const info = infoOf(key);
  if (!info) missingInfo.push(key);
  op.summary = summaries.get(key) ?? sentence(info?.name);
  if (!summaries.has(key)) missingInfo.push(`${key} (no summary)`);
  op.description = [
    info?.comment || null,
    info ? `**Who may call:** ${info.access ?? 'see the service'}.` : null,
    info?.service ? `Served by the **${info.service}** service.` : null,
  ]
    .filter(Boolean)
    .join('\n\n');
  if (info?.permission) op['x-permission'] = info.permission;

  const recorded = samples[key] ?? [];
  // Query parameters that the document misses (classes from libs/common) but the samples use.
  for (const sample of recorded) {
    const query = new URLSearchParams(sample.request.path.split('?')[1] ?? '');
    for (const name of query.keys()) {
      op.parameters ??= [];
      if (!op.parameters.some((p) => p.name === name && p.in === 'query')) {
        op.parameters.push({ name, in: 'query', required: false, schema: { type: 'string' } });
      }
    }
  }
  // Example values for the path and query parameters.
  const first = recorded.find((s) => s.response.status < 400) ?? recorded[0];
  if (first) {
    const values = paramValues(path, first.request.path);
    for (const p of op.parameters ?? [])
      if (values[p.name] !== undefined) p.example = values[p.name];
  }
  // Request body example.
  const withBody =
    recorded.find((s) => s.request.body !== undefined && s.response.status < 400) ??
    recorded.find((s) => s.request.body !== undefined);
  if (withBody && op.requestBody?.content?.['application/json']) {
    const content = op.requestBody.content['application/json'];
    content.example = withBody.request.body;
    // A DTO declared inside a controller file has no properties in the document: add them.
    const ref = content.schema?.$ref?.split('/').at(-1);
    const schema = ref && spec.components.schemas[ref];
    if (schema && !Object.keys(schema.properties ?? {}).length) {
      schema.properties = Object.fromEntries(
        Object.entries(withBody.request.body).map(([k, v]) => [k, { type: typeof v }]),
      );
      schema.required = Object.keys(withBody.request.body);
    }
  }
  if (withBody && !op.requestBody) {
    op.requestBody = { content: { 'application/json': { example: withBody.request.body } } };
  }
  const withForm = recorded.find((s) => s.request.form);
  if (withForm) {
    op.requestBody = {
      required: true,
      content: {
        'multipart/form-data': {
          schema: {
            type: 'object',
            required: Object.keys(withForm.request.form),
            properties: Object.fromEntries(
              Object.entries(withForm.request.form).map(([k, v]) => [
                k,
                String(v).startsWith('<file')
                  ? { type: 'string', format: 'binary', description: 'PDF, JPEG or PNG' }
                  : { type: 'string', example: v },
              ]),
            ),
          },
        },
      },
    };
  }
  const withText = recorded.find((s) => s.request.text !== undefined);
  if (withText) {
    op.requestBody = {
      content: { 'text/plain': { schema: { type: 'string' }, example: withText.request.text } },
    };
  }
  // Response examples, under the status the API really answered.
  for (const sample of recorded) {
    const status = String(sample.response.status);
    op.responses ??= {};
    const response = (op.responses[status] ??= {
      description: sample.response.status < 400 ? 'Success' : 'Refused',
    });
    const body = sample.response.body;
    if (body && body.binary) {
      const type = body.contentType.split(';')[0];
      response.content = { [type]: { schema: { type: 'string', format: 'binary' } } };
      response.description = `A file (${type}${body.contentDisposition ? `, ${body.contentDisposition}` : ''})`;
    } else {
      const type = (sample.response.contentType || 'application/json').split(';')[0];
      response.content ??= {};
      response.content[type] = { ...(response.content[type] ?? {}), example: body };
    }
  }
}
// Every service answers these the same way.
spec.info.description = [
  'EduPlatform API: one gateway (this address) in front of nine services. Log in with',
  '`POST /api/v1/auth/login` (staff, parents, students) or `POST /api/v1/auth/super-admin/login`,',
  'then send `Authorization: Bearer <accessToken>`. Errors have the shape',
  '`{ "statusCode": 400, "message": "…", "error": "Bad Request" }`; 401 = not logged in,',
  '403 = not allowed (or the module is off), 404 = not found or outside your reach, 409 = conflict.',
  'Examples come from a real run (scripts/api-samples.mjs); long lists are cut to three rows.',
].join(' ');
spec.servers = [{ url: 'http://localhost:3000', description: 'Local gateway' }];
spec.tags = tagOrder.map((name) => ({ name }));

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/openapi.json`, `${JSON.stringify(spec, null, 2)}\n`);

function paramValues(template, actual) {
  const names = [...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  const pattern = new RegExp(`^${template.replace(/\{\w+\}/g, '([^/?]+)')}(?:\\?|$)`);
  const found = actual.match(pattern);
  const values = {};
  names.forEach((n, i) => (values[n] = found ? decodeURIComponent(found[i + 1]) : undefined));
  for (const [k, v] of new URLSearchParams(actual.split('?')[1] ?? '')) values[k] = v;
  return values;
}

// --- 3. Postman collection -----------------------------------------------------------------------
const LOGINS = ['POST /api/v1/auth/login', 'POST /api/v1/auth/super-admin/login'];
function postmanItem({ key, method, path, op }) {
  const recorded = samples[key] ?? [];
  const first = recorded.find((s) => s.response.status < 400) ?? recorded[0];
  const values = first ? paramValues(path, first.request.path) : {};
  const pathParams = [...path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  const queryParams = (op.parameters ?? []).filter((p) => p.in === 'query');
  const url = {
    raw: `{{baseUrl}}${path.replace(/\{(\w+)\}/g, ':$1')}`,
    host: ['{{baseUrl}}'],
    path: path
      .replace(/\{(\w+)\}/g, ':$1')
      .split('/')
      .filter(Boolean),
    variable: pathParams.map((n) => ({ key: n, value: values[n] ?? '' })),
    query: queryParams.map((p) => ({
      key: p.name,
      value: values[p.name] ?? '',
      disabled: values[p.name] === undefined,
      description: p.required ? 'required' : 'optional',
    })),
  };
  if (url.query.length) {
    const on = url.query.filter((q) => !q.disabled);
    url.raw += on.length ? `?${on.map((q) => `${q.key}=${q.value}`).join('&')}` : '';
  }
  const info = infoOf(key);
  const request = {
    method: method.toUpperCase(),
    header: [],
    url,
    description: op.description,
  };
  const isPublic = info?.access === ACCESS.Public;
  if (isPublic) request.auth = { type: 'noauth' };
  if (key.includes('/device-api/')) {
    request.header.push({ key: 'X-Device-Key', value: '{{deviceKey}}' });
  }
  const sampleBody = recorded.find((s) => s.request.body !== undefined)?.request.body;
  const sampleForm = recorded.find((s) => s.request.form)?.request.form;
  const sampleText = recorded.find((s) => s.request.text !== undefined)?.request.text;
  if (sampleForm) {
    request.body = {
      mode: 'formdata',
      formdata: Object.entries(sampleForm).map(([k, v]) =>
        String(v).startsWith('<file')
          ? { key: k, type: 'file', src: [] }
          : { key: k, value: v, type: 'text' },
      ),
    };
  } else if (sampleText !== undefined) {
    request.header.push({ key: 'Content-Type', value: 'text/plain' });
    request.body = { mode: 'raw', raw: sampleText };
  } else if (sampleBody !== undefined || op.requestBody) {
    request.header.push({ key: 'Content-Type', value: 'application/json' });
    request.body = {
      mode: 'raw',
      raw: JSON.stringify(sampleBody ?? {}, null, 2),
      options: { raw: { language: 'json' } },
    };
  }
  const item = {
    name: `${op.summary}`,
    request,
    response: recorded.map((s) => ({
      name: `${s.response.status} ${s.response.status < 400 ? 'example' : 'refused'}`,
      originalRequest: {
        method: request.method,
        header: request.header,
        url: { ...url, raw: `{{baseUrl}}${s.request.path}` },
      },
      status: statusText(s.response.status),
      code: s.response.status,
      _postman_previewlanguage: s.response.body?.binary ? 'text' : 'json',
      header: [{ key: 'Content-Type', value: s.response.contentType || 'application/json' }],
      body: s.response.body?.binary
        ? `<${s.response.body.contentType}, ${s.response.body.bytes} bytes>`
        : typeof s.response.body === 'string'
          ? s.response.body
          : JSON.stringify(s.response.body, null, 2),
    })),
  };
  if (LOGINS.includes(key)) {
    item.event = [
      {
        listen: 'test',
        script: {
          type: 'text/javascript',
          exec: [
            '// Keeps the token for the other requests of the collection.',
            'const body = pm.response.json();',
            "if (body.accessToken) pm.collectionVariables.set('token', body.accessToken);",
          ],
        },
      },
    ];
  }
  return item;
}

function statusText(code) {
  return (
    {
      200: 'OK',
      201: 'Created',
      400: 'Bad Request',
      401: 'Unauthorized',
      403: 'Forbidden',
      404: 'Not Found',
      409: 'Conflict',
    }[code] ?? String(code)
  );
}

const collection = {
  info: {
    name: 'EduPlatform API',
    description: [
      'Every endpoint of the EduPlatform API, through the gateway, with real example responses.',
      '',
      'The folders follow the order of use: open them from top to bottom. In each folder the main steps come first; "More" holds the lists, changes and deletes.',
      '',
      '1. Set `baseUrl` (default http://localhost:3000).',
      '2. Run **Log in as the super admin** (folder 1) or **Log in** (folder 2): the token is saved into `token` and used by every request.',
      '3. Path variables (`:id`) are filled with the ids of the sample run: replace them with ids from your own data.',
      '',
      "Generated by `node scripts/api-collection.mjs` from the gateway's OpenAPI document and `docs/api/samples.json`.",
    ].join('\n'),
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{token}}', type: 'string' }] },
  variable: [
    { key: 'baseUrl', value: 'http://localhost:3000' },
    { key: 'token', value: '' },
    { key: 'deviceKey', value: '' },
  ],
  item: FLOWS.map((flow, i) => ({
    name: `${i + 1}. ${flow.title}`,
    description: `**${flow.who}.** ${flow.about}`,
    item: [
      ...flow.steps.map((key) => postmanItem(byKey.get(key))),
      { name: 'More', item: flow.also.map((key) => postmanItem(byKey.get(key))) },
    ],
  })),
};
writeFileSync(
  `${OUT}/EduPlatform.postman_collection.json`,
  `${JSON.stringify(collection, null, 2)}\n`,
);

// --- 4. README ---------------------------------------------------------------------------------
const md = [];
md.push('# EduPlatform API reference');
md.push('');
md.push(
  'Every endpoint of the API in the order people use it, who may call it, and a real sample response. The same list is in',
);
md.push('a playground and two files you can import:');
md.push('');
md.push(
  '- **Playground**: http://localhost:3000/api/playground while the backend runs. The side menu holds the flows (main headers) with their steps and other endpoints (sub headers). Log in once with the card on top: the bearer token goes with every request. Switch to *Recorded* to read the sample answers without sending anything.',
);
md.push(
  '- [`EduPlatform.postman_collection.json`](EduPlatform.postman_collection.json): **Postman** → Import. Set `baseUrl`, run *Log in*, and the token is used by every request. Folders follow the flows below; each request has its sample response saved as an example.',
);
md.push(
  '- [`openapi.json`](openapi.json): **Swagger / OpenAPI 3**. Open it in https://editor.swagger.io, import it into Postman or Insomnia, or generate a client. The running gateway serves the same document (without the examples) at http://localhost:3000/api/docs.',
);
md.push('');
md.push(
  'All calls go to the gateway (`http://localhost:3000`). Send `Authorization: Bearer <accessToken>` from a login. Errors look like',
);
md.push(
  '`{ "statusCode": 403, "message": "You don\'t have permission to do this", "error": "Forbidden" }`.',
);
md.push(
  'Ids are UUIDv7, dates are `YYYY-MM-DD`, times are ISO 8601 in UTC. Lists in the samples are cut to three rows.',
);
md.push('');
md.push(
  `**${operations.length} endpoints** in ${FLOWS.length} flows. To record the samples again: see [How these files are made](#how-these-files-are-made).`,
);
md.push('');
md.push('## Contents');
md.push('');
FLOWS.forEach((flow, i) => {
  const heading = `${i + 1}. ${flow.title}`;
  const count = flow.steps.length + flow.also.length;
  md.push(`${i + 1}. [${flow.title}](#${slug(heading)}) (${count}): ${flow.who}`);
});
md.push('');
/** A step used in two flows (such as changing a password) has its sample in the first one. */
const written = new Set();
const row = (key) => {
  const o = byKey.get(key);
  return `| \`${o.method.toUpperCase()}\` | \`${o.path}\` | ${escape(o.op.summary)} | ${infoOf(key)?.access ?? ''} |`;
};
FLOWS.forEach((flow, i) => {
  md.push(`## ${i + 1}. ${flow.title}`, '', `**${flow.who}.** ${flow.about}`, '');
  md.push('| Step | Method | Path | What it does | Who may call |', '|---|---|---|---|---|');
  flow.steps.forEach((key, n) => md.push(`| ${n + 1} ${row(key)}`));
  md.push('', '**More in this flow**', '');
  md.push('| Method | Path | What it does | Who may call |', '|---|---|---|---|');
  flow.also.forEach((key) => md.push(row(key)));
  md.push('');
  const ops = [...flow.steps, ...flow.also].map((key) => byKey.get(key));
  for (const o of ops) {
    const recorded = samples[o.key] ?? [];
    if (!recorded.length || written.has(o.key)) continue;
    written.add(o.key);
    md.push(`<details><summary><code>${o.method.toUpperCase()} ${o.path}</code></summary>`);
    md.push('');
    for (const s of recorded) {
      md.push(`Request: \`${o.method.toUpperCase()} ${s.request.path}\``);
      md.push('');
      if (s.request.body !== undefined)
        md.push('```json', JSON.stringify(s.request.body, null, 2), '```', '');
      if (s.request.form)
        md.push(
          'Form fields (multipart):',
          '```',
          JSON.stringify(s.request.form, null, 2),
          '```',
          '',
        );
      if (s.request.text !== undefined)
        md.push('Body (text/plain):', '```', s.request.text.trimEnd(), '```', '');
      md.push(`Response \`${s.response.status}\`:`);
      md.push('');
      const body = s.response.body;
      if (body?.binary)
        md.push(
          `A file: \`${body.contentType}\`, ${body.bytes} bytes${body.contentDisposition ? `, \`${body.contentDisposition}\`` : ''}.`,
          '',
        );
      else
        md.push(
          '```json',
          typeof body === 'string' ? body : JSON.stringify(body, null, 2),
          '```',
          '',
        );
    }
    md.push('</details>');
    md.push('');
  }
});
md.push('## How these files are made');
md.push('');
md.push(
  '1. Start the stack on **empty** sample databases (never on real data), e.g. with `DATABASE_URL=postgres://edu_app:edu_app@localhost:5432/edusamples` and `DIRECT_DATABASE_URL=postgres://edu_owner:edu_owner@localhost:5432/edusamples`: create the `edusamples_*` databases, then `npm run db:migrate && npm run db:seed && npm run build && npm start`.',
);
md.push(
  '2. `node scripts/api-samples.mjs` walks through a whole story (organizations, structure, staff, students, attendance, exams, the parent portal) and saves every exchange in `docs/api/samples.json`.',
);
md.push(
  "3. `node scripts/api-collection.mjs` joins the gateway's OpenAPI document, the controllers' access rules and the samples into the files here, in the order of `scripts/api-flows.mjs` (add a new endpoint there and in `scripts/api-summaries.txt`).",
);
md.push('');
writeFileSync(`${OUT}/README.md`, md.join('\n'));

// --- 5. The playground's data ------------------------------------------------------------------
/** The fields of a request body, nested ones as "guardians[].phone". */
function fieldsOf(schema, prefix = '', depth = 0) {
  const real = schema?.$ref ? spec.components.schemas[schema.$ref.split('/').at(-1)] : schema;
  if (!real?.properties || depth > 3) return [];
  return Object.entries(real.properties).flatMap(([name, value]) => {
    const inner = value.allOf?.[0] ?? value;
    const list = inner.type === 'array';
    const item = list ? inner.items : inner;
    const target = item?.$ref ? spec.components.schemas[item.$ref.split('/').at(-1)] : item;
    const values = target?.enum ?? inner.enum;
    const type = values ? values.join(' | ') : (target?.format ?? target?.type ?? 'object');
    const full = `${prefix}${name}`;
    return [
      {
        name: full,
        type: list ? `list of ${type}` : type,
        required: real.required?.includes(name) ?? false,
        note: value.description ?? '',
      },
      ...fieldsOf(item, `${full}${list ? '[]' : ''}.`, depth + 1),
    ];
  });
}

/** Examples for query parameters the sample run did not use. */
const PARAM_EXAMPLES = {
  'GET /api/v1/super-admin/organizations search': 'vidya',
  'GET /api/v1/students search': 'Aarav',
  'GET /api/v1/users search': 'Lakshmi',
  'GET /api/v1/public-exam-results search': '2658101234',
  month: '2026-11',
  mine: 'true',
  period: '1',
  from: '2026-11-01',
  to: '2026-11-30',
};
/** Every value the sample run gave a query or path parameter: name -> value. */
const usedValues = {};
for (const [key, list] of Object.entries(samples))
  for (const { request } of list) {
    const [path, query = ''] = request.path.split('?');
    for (const [name, value] of new URLSearchParams(query)) if (value) usedValues[name] ??= value;
    const ofBody = request.body ?? {};
    for (const name of ['classId', 'academicYearId', 'branchId', 'examTypeId'])
      if (typeof ofBody[name] === 'string') usedValues[name] ??= ofBody[name];
    if (key === 'PATCH /api/v1/exam-types/{id}') usedValues.examTypeIds ??= path.split('/').at(-1);
  }
const paramOf = (key) => (p) => ({
  name: p.name,
  in: p.in,
  required: !!p.required,
  note: p.description ?? '',
  values: p.schema?.enum,
  example:
    p.schema?.enum?.[0] ??
    PARAM_EXAMPLES[`${key} ${p.name}`] ??
    usedValues[p.name] ??
    PARAM_EXAMPLES[p.name],
});

/** Two lists were empty in the sample run: a row written by hand, as the service answers it. */
const BY_HAND = {
  'GET /api/v1/attendance/alerts': {
    id: '01a2a719-d001-7a10-8c11-2f6b7c8d9e01',
    organizationId: '01a2a718-b93d-7713-8f7c-44f221b44b8c',
    branchId: '01a2a718-b9c8-7f83-85d1-883036837c78',
    studentId: '01a2a719-bca7-7203-b7c1-2d28b3bae576',
    studentName: 'Anil Kumar',
    month: '2026-11',
    percentage: 68.2,
    threshold: 75,
    channel: 'APP',
    recipient: null,
    message:
      "Anil Kumar's attendance over the last 30 days is 68.2% (below 75%). Please contact the school.",
    status: 'SENT',
    createdAt: '2026-12-01T03:30:00.000Z',
  },
  'GET /api/v1/attendance/devices/{id}/polls': {
    id: '01a2a719-d002-7a10-8c11-2f6b7c8d9e02',
    organizationId: '01a2a718-b93d-7713-8f7c-44f221b44b8c',
    branchId: '01a2a718-b9c8-7f83-85d1-883036837c78',
    deviceId: '01a2a719-c3c7-74f3-91bb-f985eb568e19',
    polledAt: '2026-12-01T03:30:00.000Z',
    ok: true,
    httpStatus: 200,
    durationMs: 184,
    message: null,
    punchCount: 12,
    lastPunchAt: '2026-12-01T03:28:41.000Z',
  },
};
/** The recorded samples; an empty list gets its row, marked byHand. */
function samplesOf(key) {
  const row = BY_HAND[key];
  return (samples[key] ?? []).map((sample) =>
    row && Array.isArray(sample.response.body) && !sample.response.body.length
      ? { ...sample, byHand: true, response: { ...sample.response, body: [row] } }
      : sample,
  );
}

const playground = {
  flows: FLOWS,
  // The day of the sample run and the names behind its ids, to fill in a live server's own.
  ...JSON.parse(readFileSync(`${OUT}/sample-records.json`, 'utf8')),
  operations: Object.fromEntries(
    operations.map(({ key, op }) => {
      const info = infoOf(key);
      const json = op.requestBody?.content?.['application/json']?.schema;
      return [
        key,
        {
          summary: op.summary,
          access: (info?.access ?? '').replace(/`/g, ''),
          service: info?.service ?? '',
          note: info?.comment ?? '',
          params: (op.parameters ?? [])
            .filter((p) => p.in === 'path' || p.in === 'query')
            .map(paramOf(key)),
          fields: fieldsOf(json),
          samples: samplesOf(key),
        },
      ];
    }),
  ),
};
writeFileSync(`${OUT}/playground-data.json`, `${JSON.stringify(playground)}\n`);

function slug(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/ /g, '-');
}
function escape(text = '') {
  return text.replace(/\|/g, '\\|');
}

console.log(`${operations.length} operations, ${tagOrder.length} tags, ${FLOWS.length} flows.`);
const noSample = operations.filter((o) => !samples[o.key]).map((o) => o.key);
if (noSample.length) console.log('Without a sample:', noSample);
if (missingInfo.length) console.log('Not found in the controllers:', missingInfo);
