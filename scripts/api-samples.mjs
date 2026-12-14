/**
 * Records real request / response samples of the API for docs/api (the Postman collection, the
 * OpenAPI file with examples and docs/api/README.md, made by scripts/api-collection.mjs).
 *
 * It walks through a whole story against a running stack (gateway on API_URL, default
 * http://localhost:3000): the super admin creates organizations, an Intermediate college sets up
 * its structure, staff, students, attendance and exams, and a parent opens the portal. Every call
 * the story makes is saved in docs/api/samples.json under "METHOD /path/{template}".
 *
 * Run it on an EMPTY, freshly seeded set of databases (never on real data):
 *   DATABASE_URL=.../edusamples npm run db:setup && npm run db:migrate && npm run db:seed
 *   node scripts/start.mjs            # with the same DATABASE_URL, in another terminal
 *   node scripts/api-samples.mjs
 * It reads the super admin's login from SEED_SUPER_ADMIN_EMAIL / SEED_SUPER_ADMIN_PASSWORD (.env).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { authenticator } = require('otplib');

const API = process.env.API_URL ?? 'http://localhost:3000';
const OUT = 'docs/api/samples.json';

// --- .env (only the two seed values) --------------------------------------------------------
function envValue(name) {
  if (process.env[name]) return process.env[name];
  if (!existsSync('.env')) return undefined;
  const line = readFileSync('.env', 'utf8')
    .split('\n')
    .find((l) => l.startsWith(`${name}=`));
  return line?.slice(name.length + 1).replace(/^"|"$/g, '');
}

// --- Recording ----------------------------------------------------------------------------------
const samples = {};
const problems = [];

/** Shortens tokens and keys so the samples stay readable (they are never real secrets). */
function tidy(value) {
  if (Array.isArray(value)) {
    // Long lists of records: three are enough to show the shape. Lists of plain values stay whole.
    const records = value.some((v) => v && typeof v === 'object');
    return (records ? value.slice(0, 3) : value).map(tidy);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        typeof v === 'string' && /^(accessToken|token)$/.test(k) ? `${v.slice(0, 24)}…` : tidy(v),
      ]),
    );
  }
  return value;
}

/**
 * Calls the API and records the exchange. `route` is "METHOD /api/v1/path/{param}" as in the
 * OpenAPI document; `params` fills the {param}s.
 */
async function call(route, options = {}) {
  const [method, template] = route.split(' ');
  const { as, params = {}, query, body, headers = {}, form, text, expect, record = true } = options;
  let path = template.replace(/\{(\w+)\}/g, (_, name) => {
    if (params[name] === undefined) throw new Error(`${route}: no value for {${name}}`);
    return encodeURIComponent(params[name]);
  });
  const qs = query
    ? new URLSearchParams(
        Object.entries(query).filter(([, v]) => v !== undefined && v !== null),
      ).toString()
    : '';
  if (qs) path += `?${qs}`;
  const init = { method, headers: { ...headers } };
  if (as) init.headers.Authorization = `Bearer ${as}`;
  if (form) {
    const data = new FormData();
    for (const [k, v] of Object.entries(form)) {
      if (v && v.bytes) data.append(k, new Blob([v.bytes], { type: v.type }), v.name);
      else data.append(k, v);
    }
    init.body = data;
  } else if (text !== undefined) {
    init.headers['Content-Type'] = 'text/plain';
    init.body = text;
  } else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res = await fetch(API + path, init);
  if (res.status === 429) {
    // Logins are limited per minute: wait for the window to pass, then ask again.
    await new Promise((r) => setTimeout(r, 61_000));
    res = await fetch(API + path, init);
  }
  const type = res.headers.get('content-type') ?? '';
  let data;
  if (type.includes('json')) data = await res.json();
  else if (type.startsWith('text/')) data = await res.text();
  else {
    const bytes = Buffer.from(await res.arrayBuffer());
    data = {
      binary: true,
      contentType: type,
      bytes: bytes.length,
      contentDisposition: res.headers.get('content-disposition') ?? undefined,
    };
  }
  const ok = expect ? res.status === expect : res.status < 300;
  if (!ok) problems.push(`${route} -> ${res.status} ${JSON.stringify(data).slice(0, 300)}`);
  if (record) {
    const sample = {
      request: {
        path,
        ...(form
          ? {
              form: Object.fromEntries(
                Object.entries(form).map(([k, v]) => [k, v && v.bytes ? `<file ${v.name}>` : v]),
              ),
            }
          : {}),
        ...(text !== undefined ? { text } : {}),
        ...(body !== undefined ? { body } : {}),
        ...(headers['X-Device-Key'] ? { deviceKey: true } : {}),
      },
      response: { status: res.status, contentType: type, body: tidy(data) },
    };
    const list = (samples[route] ??= []);
    // One success and one refusal per route are enough.
    const success = res.status < 400;
    if (!list.some((s) => s.response.status < 400 === success)) list.push(sample);
  }
  return data;
}

// --- Small files for uploads ---------------------------------------------------------------
// A 1x1 PNG (the report-card logo and a student's photo document).
const png = {
  bytes: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  ),
  type: 'image/png',
  name: 'logo.png',
};
const pdf = {
  bytes: Buffer.from(
    '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
  ),
  type: 'application/pdf',
  name: 'transfer-certificate.pdf',
};

// --- Dates (India time) ----------------------------------------------------------------------
const TZ = 'Asia/Kolkata';
function day(daysAgo) {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
}
/** The last school day (Mon–Sat) on or before `daysAgo` days ago. */
function schoolDay(daysAgo) {
  for (let n = daysAgo; ; n++) {
    const weekday = new Date(`${day(n)}T12:00:00+05:30`).getUTCDay();
    if (weekday !== 0) return day(n);
  }
}
const at = (date, time) => `${date}T${time}:00+05:30`;
const TODAY = schoolDay(0);
const YESTERDAY = schoolDay(1 + (day(0) === TODAY ? 0 : 1));
const MONTH = TODAY.slice(0, 7);

// --- Logins ------------------------------------------------------------------------------------
async function login(route, email, password, code) {
  const res = await call(route, { body: { email, password, ...(code ? { code } : {}) } });
  if (!res.accessToken) throw new Error(`Login failed for ${email}: ${JSON.stringify(res)}`);
  let token = res.accessToken;
  if (res.user?.mustChangePassword) {
    const next = `${password}-New1`;
    await call('POST /api/v1/auth/change-password', {
      as: token,
      body: { currentPassword: password, newPassword: next },
    });
    const again = await call(route, { body: { email, password: next }, record: false });
    token = again.accessToken;
    passwords.set(email, next);
  }
  return token;
}
const passwords = new Map();

// ================================================================================================
async function main() {
  const superEmail = envValue('SEED_SUPER_ADMIN_EMAIL') ?? 'superadmin@eduplatform.local';
  const superPassword = envValue('SEED_SUPER_ADMIN_PASSWORD');
  if (!superPassword) throw new Error('Set SEED_SUPER_ADMIN_PASSWORD');

  await call('GET /api/v1/health');

  // --- Super admin ------------------------------------------------------------------------------
  const sa = await login('POST /api/v1/auth/super-admin/login', superEmail, superPassword);
  await call('GET /api/v1/auth/me', { as: sa });
  await call('GET /api/v1/super-admin/dashboard', { as: sa });
  const modules = await call('GET /api/v1/super-admin/modules', { as: sa });
  await call('GET /api/v1/super-admin/permissions', { as: sa });
  await call('GET /api/v1/super-admin/predefined-roles', { as: sa });
  await call('POST /api/v1/super-admin/predefined-roles', {
    as: sa,
    body: {
      name: 'Exam cell',
      description: 'Enters marks and prints report cards',
      permissions: ['evaluation.exam.view', 'evaluation.marks.enter'],
    },
  });
  const predefined = await call('GET /api/v1/super-admin/predefined-roles', {
    as: sa,
    record: false,
  });
  const examCell = predefined.find((r) => r.name === 'Exam cell');
  if (examCell) {
    await call('PUT /api/v1/super-admin/predefined-roles/{key}', {
      as: sa,
      params: { key: examCell.key },
      body: {
        permissions: ['evaluation.exam.view', 'evaluation.marks.enter', 'students.student.view'],
      },
    });
    await call('DELETE /api/v1/super-admin/predefined-roles/{key}', {
      as: sa,
      params: { key: examCell.key },
    });
  }
  await call('POST /api/v1/super-admin/predefined-roles/{key}/reset', {
    as: sa,
    params: { key: 'junior_faculty' },
  });

  const org = await call('POST /api/v1/super-admin/organizations', {
    as: sa,
    body: {
      name: 'Sri Vidya Junior College',
      slug: 'sri-vidya',
      code: 'SVJC',
      type: 'INTERMEDIATE',
      contactName: 'K. Ramesh',
      contactEmail: 'office@srividya.example',
      contactPhone: '9848012345',
      admin: { name: 'Lakshmi Prasad', email: 'admin@srividya.example', password: 'Admin@12345' },
      branches: [
        { name: 'KPHB Campus', code: 'KPHB' },
        { name: 'Ameerpet Campus', code: 'AMP' },
      ],
    },
  });
  for (const m of modules) {
    await call('PUT /api/v1/super-admin/organizations/{id}/modules/{moduleKey}', {
      as: sa,
      params: { id: org.id, moduleKey: m.key },
      body: { enabled: true },
    });
  }
  await call('GET /api/v1/super-admin/organizations', { as: sa });
  await call('PATCH /api/v1/super-admin/organizations/{id}', {
    as: sa,
    params: { id: org.id },
    body: { contactPhone: '9848012399' },
  });
  const extra = await call('POST /api/v1/super-admin/organizations/{id}/branches', {
    as: sa,
    params: { id: org.id },
    body: { name: 'Dilsukhnagar Campus', code: 'DSNR' },
  });
  await call('POST /api/v1/super-admin/organizations/{id}/branches/{branchId}/deactivate', {
    as: sa,
    params: { id: org.id, branchId: extra.id },
  });
  await call('POST /api/v1/super-admin/organizations/{id}/branches/{branchId}/activate', {
    as: sa,
    params: { id: org.id, branchId: extra.id },
  });
  await call('DELETE /api/v1/super-admin/organizations/{id}/branches/{branchId}', {
    as: sa,
    params: { id: org.id, branchId: extra.id },
  });
  const orgDetails = await call('GET /api/v1/super-admin/organizations/{id}', {
    as: sa,
    params: { id: org.id },
  });
  const KPHB = orgDetails.branches.find((b) => b.code === 'KPHB').id;
  const AMP = orgDetails.branches.find((b) => b.code === 'AMP').id;

  // A school, to show the school-classes screen, suspend and activate.
  const school = await call('POST /api/v1/super-admin/organizations', {
    as: sa,
    record: false,
    body: {
      name: 'Little Flower High School',
      slug: 'little-flower',
      code: 'LFHS',
      type: 'SCHOOL',
      admin: { name: 'Mary Joseph', email: 'admin@littleflower.example', password: 'Admin@12345' },
      branches: [{ name: 'Main', code: 'MAIN' }],
    },
  });
  await call('PUT /api/v1/super-admin/organizations/{id}/modules/{moduleKey}', {
    as: sa,
    record: false,
    params: { id: school.id, moduleKey: 'academic' },
    body: { enabled: true },
  });
  // A degree college, for courses and specializations.
  const degree = await call('POST /api/v1/super-admin/organizations', {
    as: sa,
    record: false,
    body: {
      name: 'Vignan Degree College',
      slug: 'vignan-degree',
      code: 'VDC',
      type: 'DEGREE',
      admin: { name: 'Suresh Rao', email: 'admin@vignan.example', password: 'Admin@12345' },
      branches: [{ name: 'Main', code: 'MAIN' }],
    },
  });
  await call('PUT /api/v1/super-admin/organizations/{id}/modules/{moduleKey}', {
    as: sa,
    record: false,
    params: { id: degree.id, moduleKey: 'academic' },
    body: { enabled: true },
  });

  // --- School: classes; suspend / activate ----------------------------------------------------
  const schoolAdmin = await login(
    'POST /api/v1/auth/login',
    'admin@littleflower.example',
    'Admin@12345',
  );
  await call('PUT /api/v1/academic-structure/school-classes', {
    as: schoolAdmin,
    body: { codes: ['LKG', 'UKG', 'C1', 'C2', 'C3'] },
  });
  await call('POST /api/v1/super-admin/organizations/{id}/suspend', {
    as: sa,
    params: { id: school.id },
  });
  await call('POST /api/v1/super-admin/organizations/{id}/activate', {
    as: sa,
    params: { id: school.id },
  });

  // --- Degree: courses and specializations -----------------------------------------------------
  const degreeAdmin = await login('POST /api/v1/auth/login', 'admin@vignan.example', 'Admin@12345');
  const bcom = await call('POST /api/v1/academic-structure/courses', {
    as: degreeAdmin,
    body: { name: 'B.Com', code: 'BCOM', years: 3 },
  });
  const bsc = await call('POST /api/v1/academic-structure/courses', {
    as: degreeAdmin,
    record: false,
    body: { name: 'B.Sc', code: 'BSC' },
  });
  const mpcs = await call('POST /api/v1/academic-structure/courses/{id}/specializations', {
    as: degreeAdmin,
    params: { id: bsc.id },
    body: { name: 'Maths, Physics, Computers', code: 'MPCS', years: 3 },
  });
  await call('PATCH /api/v1/academic-structure/programmes/{id}', {
    as: degreeAdmin,
    params: { id: mpcs.id ?? bsc.id },
    body: { name: 'Maths, Physics, Computer Science' },
  });
  await call('DELETE /api/v1/academic-structure/programmes/{id}', {
    as: degreeAdmin,
    params: { id: bcom.id },
  });

  // --- Organization admin: own organization -----------------------------------------------------
  const admin = await login('POST /api/v1/auth/login', 'admin@srividya.example', 'Admin@12345');
  await call('GET /api/v1/auth/me', { as: admin, record: false });
  await call('GET /api/v1/dashboard', { as: admin });
  await call('GET /api/v1/organization', { as: admin });
  await call('PATCH /api/v1/organization', {
    as: admin,
    body: { contactName: 'K. Ramesh (Office)' },
  });
  await call('GET /api/v1/organization/settings', { as: admin });
  await call('PUT /api/v1/organization/admission-numbering', {
    as: admin,
    body: { mode: 'AUTOMATIC', pattern: '{CODE}/{YY}/{SEQ:4}' },
  });
  await call('GET /api/v1/branches', { as: admin });
  await call('GET /api/v1/branches/{id}', { as: admin, params: { id: KPHB } });
  await call('PATCH /api/v1/branches/{id}', {
    as: admin,
    params: { id: AMP },
    body: { name: 'Ameerpet Campus' },
  });

  // Years.
  const year = await call('POST /api/v1/academic-years', {
    as: admin,
    body: { name: '2026-27', startsOn: '2026-06-01', endsOn: '2027-03-31' },
  });
  await call('POST /api/v1/academic-years/{id}/activate', { as: admin, params: { id: year.id } });
  const nextYear = await call('POST /api/v1/academic-years', {
    as: admin,
    record: false,
    body: { name: '2027-28', startsOn: '2027-06-01', endsOn: '2028-03-31' },
  });
  await call('PATCH /api/v1/academic-years/{id}', {
    as: admin,
    params: { id: nextYear.id },
    body: { name: '2027-28 (planned)' },
  });
  const spare = await call('POST /api/v1/academic-years', {
    as: admin,
    record: false,
    body: { name: '2030-31', startsOn: '2030-06-01', endsOn: '2031-03-31' },
  });
  await call('DELETE /api/v1/academic-years/{id}', { as: admin, params: { id: spare.id } });
  await call('GET /api/v1/academic-years', { as: admin });

  // Structure.
  await call('PUT /api/v1/academic-structure/level-names', {
    as: admin,
    body: { names: ['Year', 'Group', 'Stream', 'Section'] },
  });
  await call('PUT /api/v1/academic-structure/groups', {
    as: admin,
    body: { codes: ['MPC', 'BIPC', 'CEC'] },
  });
  await call('POST /api/v1/academic-structure/streams', {
    as: admin,
    body: { groupCode: 'MPC', name: 'IIT-JEE Coaching', code: 'IIT' },
  });
  await call('POST /api/v1/academic-structure/streams', {
    as: admin,
    record: false,
    body: { groupCode: 'BIPC', name: 'NEET Long Term', code: 'NLT', longTerm: true },
  });
  await call('PATCH /api/v1/academic-structure/streams/{group}/{code}', {
    as: admin,
    params: { group: 'MPC', code: 'IIT' },
    body: { name: 'IIT-JEE Integrated' },
  });
  await call('DELETE /api/v1/academic-structure/streams/{group}/{code}', {
    as: admin,
    params: { group: 'BIPC', code: 'NLT' },
  });
  await call('PUT /api/v1/branches/{id}/groups', {
    as: admin,
    params: { id: AMP },
    body: { codes: ['MPC', 'BIPC'] },
  });
  const structure = await call('GET /api/v1/academic-structure', { as: admin, record: false });
  const node = (codes) => {
    let parentId = null;
    for (const code of codes) {
      const found = structure.classes.find((c) => c.parentId === parentId && c.code === code);
      if (!found) throw new Error(`No class ${codes.join(' > ')}`);
      parentId = found.id;
    }
    return parentId;
  };
  const jrMpcReg = node(['JR', 'MPC', 'REG']);
  const jrMpcIit = node(['JR', 'MPC', 'IIT']);
  const jrBipcReg = node(['JR', 'BIPC', 'REG']);
  const srMpcReg = node(['SR', 'MPC', 'REG']);
  const section = async (branch, parentId, name, code, record = false) =>
    call('POST /api/v1/branches/{id}/sections', {
      as: admin,
      record,
      params: { id: branch },
      body: { parentId, name, code },
    });
  const A = await section(KPHB, jrMpcReg, 'A', 'A', true);
  const B = await section(KPHB, jrMpcReg, 'B', 'B');
  const I1 = await section(KPHB, jrMpcIit, 'IIT-1', 'I1');
  const BiA = await section(AMP, jrBipcReg, 'A', 'A');
  const SrA = await section(KPHB, srMpcReg, 'A', 'A');
  const temp = await section(KPHB, jrMpcReg, 'Z', 'Z');
  await call('GET /api/v1/branches/{id}/sections', { as: admin, params: { id: KPHB } });
  await call('PATCH /api/v1/classes/{id}', {
    as: admin,
    params: { id: B.id },
    body: { name: 'B (English medium)' },
  });
  await call('DELETE /api/v1/classes/{id}', { as: admin, params: { id: temp.id } });
  await call('GET /api/v1/academic-structure', { as: admin });

  // Subjects and chapters.
  const subj = {};
  for (const [name, code] of [
    ['Mathematics IA', 'MATH1A'],
    ['Physics', 'PHY'],
    ['Chemistry', 'CHE'],
    ['English', 'ENG'],
    ['Botany', 'BOT'],
  ]) {
    subj[code] = await call('POST /api/v1/subjects', {
      as: admin,
      record: code === 'MATH1A',
      body: { name, code },
    });
  }
  const sanskrit = await call('POST /api/v1/subjects', {
    as: admin,
    record: false,
    body: { name: 'Sanskrit', code: 'SKT' },
  });
  await call('PATCH /api/v1/subjects/{id}', {
    as: admin,
    params: { id: subj.ENG.id },
    body: { name: 'English (Paper I)' },
  });
  await call('DELETE /api/v1/subjects/{id}', { as: admin, params: { id: sanskrit.id } });
  await call('GET /api/v1/subjects', { as: admin });
  await call('POST /api/v1/subjects/{id}/chapters', {
    as: admin,
    params: { id: subj.MATH1A.id },
    body: { names: ['Functions', 'Mathematical Induction', 'Matrices', 'Addition of Vectors'] },
  });
  let chapters = await call('GET /api/v1/subjects/{id}/chapters', {
    as: admin,
    params: { id: subj.MATH1A.id },
  });
  chapters = Array.isArray(chapters) ? chapters : (chapters.chapters ?? []);
  await call('PUT /api/v1/subjects/{id}/chapters/order', {
    as: admin,
    params: { id: subj.MATH1A.id },
    body: { chapterIds: [...chapters.map((c) => c.id)].reverse() },
  });
  await call('PATCH /api/v1/chapters/{id}', {
    as: admin,
    params: { id: chapters[0].id },
    body: { name: 'Functions and Relations' },
  });
  await call('DELETE /api/v1/chapters/{id}', { as: admin, params: { id: chapters.at(-1).id } });
  const mpcSubjects = [subj.MATH1A.id, subj.PHY.id, subj.CHE.id, subj.ENG.id];
  await call('PUT /api/v1/classes/{id}/subjects', {
    as: admin,
    params: { id: jrMpcReg },
    body: { subjectIds: mpcSubjects },
  });
  await call('GET /api/v1/classes/{id}/subjects', { as: admin, params: { id: A.id } });

  // Calendar.
  await call('PUT /api/v1/calendar/weekly-off', { as: admin, body: { days: [0] } });
  const holiday = await call('POST /api/v1/holidays', {
    as: admin,
    body: { name: 'Sankranti', startsOn: '2027-01-13', endsOn: '2027-01-16' },
  });
  const localHoliday = await call('POST /api/v1/holidays', {
    as: admin,
    record: false,
    body: { branchId: AMP, name: 'Local festival', startsOn: '2026-12-20' },
  });
  await call('DELETE /api/v1/holidays/{id}', { as: admin, params: { id: localHoliday.id } });
  await call('GET /api/v1/calendar', {
    as: admin,
    query: { from: '2027-01-01', to: '2027-01-31' },
  });
  void holiday;

  // --- Users and roles ----------------------------------------------------------------------------
  await call('GET /api/v1/permissions', { as: admin });
  const roles = await call('GET /api/v1/roles', { as: admin });
  const role = (key) => roles.find((r) => r.templateKey === key)?.id;
  const custom = await call('POST /api/v1/roles', {
    as: admin,
    body: {
      name: 'Hostel warden',
      description: 'Sees students and marks attendance',
      permissions: ['students.student.view', 'attendance.record.view', 'attendance.record.mark'],
    },
  });
  await call('GET /api/v1/roles/{id}', { as: admin, params: { id: custom.id } });
  await call('PATCH /api/v1/roles/{id}', {
    as: admin,
    params: { id: custom.id },
    body: { description: 'Sees students of the hostel and marks attendance' },
  });
  await call('POST /api/v1/roles/{id}/reset', {
    as: admin,
    params: { id: role('junior_faculty') },
  });
  await call('DELETE /api/v1/roles/{id}', { as: admin, params: { id: custom.id } });

  const addUser = (name, email, roleKey, branchId, record = false) =>
    call('POST /api/v1/users', {
      as: admin,
      record,
      body: {
        name,
        email,
        password: 'Welcome@123',
        roles: [{ roleId: role(roleKey), ...(branchId ? { branchId } : {}) }],
      },
    });
  await addUser('Ravi Kumar', 'ravi@srividya.example', 'branch_admin', KPHB, true);
  const jaya = await addUser('Jaya Sri', 'jaya@srividya.example', 'junior_faculty', KPHB);
  const sita = await addUser('Sita Devi', 'sita@srividya.example', 'branch_admin', AMP);
  const dtp = await addUser('Naveen DTP', 'naveen@srividya.example', 'dtp_operator', KPHB);
  const temporary = await addUser('Temp Clerk', 'temp@srividya.example', 'dtp_operator', KPHB);
  await call('GET /api/v1/users', { as: admin });
  await call('GET /api/v1/users/{id}', { as: admin, params: { id: jaya.id } });
  await call('PATCH /api/v1/users/{id}', {
    as: admin,
    params: { id: jaya.id },
    body: { name: 'Jaya Sri K.' },
  });
  const extraRole = await call('POST /api/v1/users/{id}/roles', {
    as: admin,
    params: { id: jaya.id },
    body: { roleId: role('senior_faculty'), branchId: AMP },
  });
  const assignmentId = extraRole.roles.find((r) => r.branch?.id === AMP)?.id;
  if (assignmentId) {
    await call('DELETE /api/v1/users/{id}/roles/{assignmentId}', {
      as: admin,
      params: { id: jaya.id, assignmentId },
    });
  }
  await call('POST /api/v1/users/{id}/deactivate', { as: admin, params: { id: temporary.id } });
  await call('POST /api/v1/users/{id}/activate', { as: admin, params: { id: temporary.id } });
  await call('POST /api/v1/users/{id}/reset-password', { as: admin, params: { id: temporary.id } });
  await call('POST /api/v1/super-admin/organizations/{id}/admins/{userId}/reset-password', {
    as: sa,
    params: {
      id: school.id,
      userId: (await call('GET /api/v1/auth/me', { as: schoolAdmin, record: false })).id,
    },
  });

  const raviToken = await login('POST /api/v1/auth/login', 'ravi@srividya.example', 'Welcome@123');
  const jayaToken = await login('POST /api/v1/auth/login', 'jaya@srividya.example', 'Welcome@123');
  const sitaToken = await login('POST /api/v1/auth/login', 'sita@srividya.example', 'Welcome@123');
  const dtpToken = await login('POST /api/v1/auth/login', 'naveen@srividya.example', 'Welcome@123');

  // --- Students ------------------------------------------------------------------------------------
  await call('GET /api/v1/document-types', { as: admin, record: false });
  const tc = await call('POST /api/v1/document-types', {
    as: admin,
    body: { name: 'Transfer certificate', isRequired: true, visibleInPortal: true },
  });
  const photoType = await call('POST /api/v1/document-types', {
    as: admin,
    record: false,
    body: { name: 'Passport photo' },
  });
  const oldType = await call('POST /api/v1/document-types', {
    as: admin,
    record: false,
    body: { name: 'Old form' },
  });
  await call('PATCH /api/v1/document-types/{id}', {
    as: admin,
    params: { id: photoType.id },
    body: { isRequired: true },
  });
  await call('DELETE /api/v1/document-types/{id}', { as: admin, params: { id: oldType.id } });
  await call('GET /api/v1/document-types', { as: admin });

  const people = [
    ['Aarav', 'Reddy', 'MALE', A.id, '9000000001', 'Srinivas Reddy'],
    ['Bhavya', 'Sharma', 'FEMALE', A.id, '9000000002', 'Rajesh Sharma'],
    ['Charan', 'Naidu', 'MALE', A.id, '9000000003', 'Venkat Naidu'],
    ['Divya', 'Rao', 'FEMALE', B.id, '9000000004', 'Mohan Rao'],
    ['Eshwar', 'Varma', 'MALE', I1.id, '9000000005', 'Krishna Varma'],
  ];
  const students = {};
  for (const [first, surname, gender, classId, phone, father] of people) {
    students[first] = await call('POST /api/v1/students', {
      as: admin,
      record: first === 'Aarav',
      body: {
        branchId: KPHB,
        admissionDate: '2026-06-10',
        enrolment: { academicYearId: year.id, classId },
        guardians: [{ fullName: father, relation: 'FATHER', phone, isPrimary: true }],
        fullName: `${first} ${surname}`,
        surname,
        dateOfBirth: '2010-03-15',
        gender,
        bloodGroup: 'B+',
        phone,
        address: 'Plot 12, KPHB Colony, Hyderabad',
        category: 'BC_B',
        residence: 'DAY_SCHOLAR',
        previousBoard: 'SSC',
        previousPercentage: 92.5,
      },
    });
  }
  students.Farah = await call('POST /api/v1/students', {
    as: admin,
    record: false,
    body: {
      branchId: AMP,
      admissionDate: '2026-06-12',
      enrolment: { academicYearId: year.id, classId: BiA.id },
      guardians: [{ fullName: 'Imran Khan', relation: 'FATHER', phone: '9000000006' }],
      fullName: 'Farah Khan',
      dateOfBirth: '2010-07-01',
      gender: 'FEMALE',
    },
  });
  const aarav = students.Aarav;
  await call('GET /api/v1/students', { as: admin, query: { branchId: KPHB } });
  const aaravDetails = await call('GET /api/v1/students/{id}', {
    as: admin,
    params: { id: aarav.id },
  });
  await call('PATCH /api/v1/students/{id}', {
    as: admin,
    params: { id: aarav.id },
    body: { pickupPoint: 'KPHB Metro', busFacility: true, learnerLevel: 'EXPERT', topRanker: true },
  });
  await call('GET /api/v1/guardians', { as: admin, query: { phone: '9000000001' } });
  const mother = await call('POST /api/v1/students/{id}/guardians', {
    as: admin,
    params: { id: aarav.id },
    body: { fullName: 'Padma Reddy', relation: 'MOTHER', phone: '9000000011' },
  });
  const motherId =
    mother?.guardianId ??
    (
      await call('GET /api/v1/students/{id}', {
        as: admin,
        params: { id: aarav.id },
        record: false,
      })
    ).guardians.find((g) => g.relation === 'MOTHER')?.guardianId;
  await call('PATCH /api/v1/students/{id}/guardians/{guardianId}', {
    as: admin,
    params: { id: aarav.id, guardianId: motherId },
    body: { occupation: 'Teacher' },
  });
  await call('DELETE /api/v1/students/{id}/guardians/{guardianId}', {
    as: admin,
    params: { id: aarav.id, guardianId: motherId },
  });
  const enrolmentId =
    aaravDetails.enrolments?.[0]?.id ??
    aaravDetails.placements?.[0]?.id ??
    aaravDetails.enrolment?.id;
  if (enrolmentId) {
    await call('PATCH /api/v1/students/{id}/enrolments/{enrolmentId}', {
      as: admin,
      params: { id: aarav.id, enrolmentId },
      body: { rollNo: '101' },
    });
  }

  // Import into section B.
  const importRows = [
    {
      fullName: 'Gopi Krishna',
      dateOfBirth: '2010-01-20',
      gender: 'MALE',
      admissionDate: '2026-06-15',
      fatherName: 'Rama Krishna',
      fatherPhone: '9000000021',
      rollNo: '21',
    },
    { fullName: 'Harika', dateOfBirth: '2010-02-30', gender: 'FEMALE' },
  ];
  await call('POST /api/v1/students/import', {
    as: dtpToken,
    record: false,
    body: { academicYearId: year.id, sectionId: B.id, dryRun: true, rows: importRows },
  });
  const imported = await call('POST /api/v1/students/import', {
    as: dtpToken,
    body: {
      academicYearId: year.id,
      sectionId: B.id,
      fileName: 'section-b.csv',
      rows: importRows,
    },
  });
  await call('GET /api/v1/students/imports', { as: admin, query: { branchId: KPHB } });
  const importId =
    imported?.run?.id ??
    (await call('GET /api/v1/students/imports', { as: admin, record: false }))[0]?.id;
  if (importId)
    await call('GET /api/v1/students/imports/{id}', { as: admin, params: { id: importId } });

  // Documents and portal access.
  const doc = await call('POST /api/v1/students/{id}/documents', {
    as: admin,
    params: { id: aarav.id },
    form: { documentTypeId: tc.id, file: pdf },
  });
  await call('POST /api/v1/students/{id}/documents', {
    as: admin,
    record: false,
    params: { id: aarav.id },
    form: { documentTypeId: photoType.id, file: { ...png, name: 'photo.png' } },
  });
  await call('GET /api/v1/students/{id}/documents', { as: admin, params: { id: aarav.id } });
  await call('PATCH /api/v1/students/{id}/documents/{docId}', {
    as: admin,
    params: { id: aarav.id, docId: doc.id },
    body: { status: 'VERIFIED', note: 'Original seen' },
  });
  await call('GET /api/v1/students/{id}/documents/{docId}/file', {
    as: admin,
    params: { id: aarav.id, docId: doc.id },
  });
  const docs = await call('GET /api/v1/students/{id}/documents', {
    as: admin,
    params: { id: aarav.id },
    record: false,
  });
  const photoDoc = (docs.documents ?? docs).find?.((d) => d.id !== doc.id);
  if (photoDoc)
    await call('DELETE /api/v1/students/{id}/documents/{docId}', {
      as: admin,
      params: { id: aarav.id, docId: photoDoc.id },
    });
  const fatherId = aaravDetails.guardians[0].guardianId;
  const parentAccess = await call('POST /api/v1/students/{id}/portal-access', {
    as: admin,
    params: { id: aarav.id },
    body: {
      for: 'GUARDIAN',
      guardianId: fatherId,
      email: 'srinivas.reddy@example.com',
      password: 'Parent@123',
    },
  });
  const studentAccess = await call('POST /api/v1/students/{id}/portal-access', {
    as: admin,
    record: false,
    params: { id: students.Bhavya.id },
    body: { for: 'STUDENT', email: 'bhavya@example.com', password: 'Student@123' },
  });
  const studentUserId = studentAccess?.userId ?? studentAccess?.id;
  if (studentUserId)
    await call('DELETE /api/v1/students/{id}/portal-access/{userId}', {
      as: admin,
      params: { id: students.Bhavya.id, userId: studentUserId },
    });
  void parentAccess;

  // Movement: change section, change branch, leave, readmit.
  await call('POST /api/v1/students/{id}/change-section', {
    as: admin,
    params: { id: students.Charan.id },
    body: { classId: B.id, effectiveOn: '2026-07-01', reason: 'Medium change', rollNo: '30' },
  });
  await call('POST /api/v1/students/{id}/change-branch', {
    as: admin,
    params: { id: students.Divya.id },
    body: {
      branchId: AMP,
      classId: BiA.id,
      effectiveOn: '2026-07-01',
      reason: 'Family moved to Ameerpet',
    },
  });
  await call('POST /api/v1/students/{id}/leave', {
    as: admin,
    params: { id: students.Eshwar.id },
    body: {
      status: 'TRANSFERRED',
      effectiveOn: '2026-08-31',
      reason: 'Moved to Vijayawada',
      destination: 'Vijayawada',
    },
  });
  await call('POST /api/v1/students/{id}/readmit', {
    as: admin,
    params: { id: students.Eshwar.id },
    body: { effectiveOn: '2026-09-15', reason: 'Came back' },
  });
  const dropped = await call('POST /api/v1/students', {
    as: admin,
    record: false,
    body: {
      branchId: KPHB,
      admissionDate: '2026-06-10',
      fullName: 'Entered By Mistake',
      dateOfBirth: '2010-01-01',
      gender: 'MALE',
    },
  });
  await call('DELETE /api/v1/students/{id}', { as: admin, params: { id: dropped.id } });

  // --- Attendance -------------------------------------------------------------------------------
  await call('PUT /api/v1/organization/attendance-settings', {
    as: admin,
    body: { timeZone: 'Asia/Kolkata', correctionDays: 3 },
  });
  await call('GET /api/v1/attendance/settings', { as: admin });
  await call('PUT /api/v1/attendance/settings', {
    as: admin,
    body: {
      markingMode: 'DAILY',
      lockDays: 3,
      threshold: 75,
      alertChannels: ['APP', 'SMS'],
      mergeRule: 'MANUAL_WINS',
    },
  });
  await call('PUT /api/v1/attendance/settings', {
    as: raviToken,
    record: false,
    body: { branchId: KPHB, threshold: 80 },
  });
  await call('GET /api/v1/attendance/settings', {
    as: admin,
    record: false,
    query: { branchId: KPHB },
  });
  const p1 = await call('POST /api/v1/attendance/periods', {
    as: admin,
    body: { branchId: KPHB, number: 1, name: 'Period 1', startsAt: '09:00', endsAt: '09:50' },
  });
  await call('POST /api/v1/attendance/periods', {
    as: admin,
    record: false,
    body: { branchId: KPHB, number: 2, name: 'Period 2', startsAt: '09:50', endsAt: '10:40' },
  });
  const p9 = await call('POST /api/v1/attendance/periods', {
    as: admin,
    record: false,
    body: { branchId: KPHB, number: 9, name: 'Extra', startsAt: '16:00', endsAt: '16:40' },
  });
  await call('PATCH /api/v1/attendance/periods/{id}', {
    as: admin,
    params: { id: p1.id },
    body: { number: 1, name: 'Period 1 (Assembly)', startsAt: '09:00', endsAt: '09:55' },
  });
  await call('DELETE /api/v1/attendance/periods/{id}', { as: admin, params: { id: p9.id } });
  await call('GET /api/v1/attendance/periods', { as: admin, query: { branchId: KPHB } });
  const workingDay = await call('PUT /api/v1/attendance/working-days', {
    as: admin,
    body: { branchId: KPHB, date: '2026-12-27', working: true, note: 'Make-up day for the rain' },
  });
  const offDay = await call('PUT /api/v1/attendance/working-days', {
    as: admin,
    record: false,
    body: { branchId: KPHB, date: '2026-12-26', working: false, note: 'Annual day' },
  });
  await call('DELETE /api/v1/attendance/working-days/{id}', {
    as: admin,
    params: { id: offDay.id },
  });
  void workingDay;
  await call('GET /api/v1/attendance/calendar', {
    as: admin,
    query: { branchId: KPHB, from: '2026-12-01', to: '2026-12-31' },
  });
  const shift = await call('POST /api/v1/attendance/shifts', {
    as: admin,
    body: {
      branchId: KPHB,
      name: 'Day scholars',
      appliesTo: 'STUDENT',
      startsAt: '09:00',
      endsAt: '16:30',
      graceMinutes: 10,
      halfDayAfterMinutes: 120,
      earlyLeaveMinutes: 15,
      minFullDayMinutes: 300,
      isDefault: true,
    },
  });
  await call('POST /api/v1/attendance/shifts', {
    as: admin,
    record: false,
    body: {
      branchId: KPHB,
      name: 'Staff',
      appliesTo: 'STAFF',
      startsAt: '08:45',
      endsAt: '17:00',
      graceMinutes: 10,
      halfDayAfterMinutes: 120,
      earlyLeaveMinutes: 15,
      minFullDayMinutes: 360,
      isDefault: true,
    },
  });
  await call('PATCH /api/v1/attendance/shifts/{id}', {
    as: admin,
    params: { id: shift.id },
    body: {
      name: 'Day scholars',
      appliesTo: 'STUDENT',
      startsAt: '09:00',
      endsAt: '16:30',
      graceMinutes: 15,
      halfDayAfterMinutes: 120,
      earlyLeaveMinutes: 15,
      minFullDayMinutes: 300,
      isDefault: true,
    },
  });
  const oldShift = await call('POST /api/v1/attendance/shifts', {
    as: admin,
    record: false,
    body: {
      branchId: KPHB,
      name: 'Old timings',
      appliesTo: 'STAFF',
      startsAt: '08:30',
      endsAt: '16:30',
      graceMinutes: 5,
      halfDayAfterMinutes: 120,
      earlyLeaveMinutes: 15,
      minFullDayMinutes: 360,
      isDefault: false,
    },
  });
  if (oldShift?.id)
    await call('DELETE /api/v1/attendance/shifts/{id}', { as: admin, params: { id: oldShift.id } });
  await call('GET /api/v1/attendance/shifts', { as: admin, query: { branchId: KPHB } });

  // Marking.
  const roster = await call('GET /api/v1/attendance/roster', {
    as: jayaToken,
    query: { classId: A.id, date: YESTERDAY },
  });
  const rosterStudents = roster.students ?? roster.rows ?? [];
  await call('POST /api/v1/attendance/markings', {
    as: jayaToken,
    body: {
      classId: A.id,
      date: YESTERDAY,
      entries: rosterStudents.map((s, i) => ({
        studentId: s.studentId ?? s.id,
        status: i === 1 ? 'ABSENT' : i === 2 ? 'LATE' : 'PRESENT',
        ...(i === 2 ? { remark: 'Bus late' } : {}),
      })),
    },
  });
  await call('POST /api/v1/attendance/markings/bulk', {
    as: admin,
    body: { date: YESTERDAY, classIds: [B.id, I1.id], status: 'PRESENT' },
  });
  await call('POST /api/v1/attendance/markings', {
    as: jayaToken,
    record: false,
    body: {
      classId: A.id,
      date: TODAY,
      entries: rosterStudents.map((s) => ({ studentId: s.studentId ?? s.id, status: 'PRESENT' })),
    },
  });
  await call('GET /api/v1/attendance/history', {
    as: admin,
    query: { studentId: students.Bhavya.id, date: YESTERDAY },
  });
  await call('GET /api/v1/attendance/daily-summary', {
    as: admin,
    query: { branchId: KPHB, date: YESTERDAY },
  });
  await call('GET /api/v1/attendance/section-report', {
    as: admin,
    query: { classId: A.id, from: `${MONTH}-01`, to: TODAY },
  });
  await call('GET /api/v1/students/{id}/attendance', {
    as: admin,
    params: { id: aarav.id },
    query: { from: `${MONTH}-01`, to: TODAY },
  });

  // Staff.
  await call('POST /api/v1/attendance/staff/check-in', { as: jayaToken, body: { branchId: KPHB } });
  await call('POST /api/v1/attendance/staff/check-out', { as: jayaToken });
  await call('GET /api/v1/attendance/staff/me', { as: jayaToken });
  await call('POST /api/v1/attendance/staff/markings', {
    as: admin,
    body: {
      branchId: KPHB,
      date: YESTERDAY,
      entries: [
        { userId: jaya.id, status: 'PRESENT', checkIn: '08:50', checkOut: '17:05' },
        { userId: dtp.id, status: 'ABSENT', remark: 'No information' },
      ],
    },
  });
  await call('GET /api/v1/attendance/staff', {
    as: admin,
    query: { branchId: KPHB, date: YESTERDAY },
  });

  // Leave.
  const staffLeave = await call('POST /api/v1/attendance/leave-requests', {
    as: jayaToken,
    body: {
      person: 'STAFF',
      branchId: KPHB,
      fromDate: '2026-12-21',
      toDate: '2026-12-22',
      reason: 'Sister’s wedding',
    },
  });
  const studentLeave = await call('POST /api/v1/attendance/leave-requests', {
    as: admin,
    record: false,
    body: {
      person: 'STUDENT',
      studentId: students.Charan.id,
      fromDate: '2026-12-15',
      toDate: '2026-12-15',
      halfDay: true,
      reason: 'Doctor’s appointment',
    },
  });
  const another = await call('POST /api/v1/attendance/leave-requests', {
    as: jayaToken,
    record: false,
    body: {
      person: 'STAFF',
      branchId: KPHB,
      fromDate: '2026-12-29',
      toDate: '2026-12-29',
      reason: 'Personal',
    },
  });
  await call('POST /api/v1/attendance/leave-requests/{id}/approve', {
    as: raviToken,
    params: { id: staffLeave.id },
    body: { note: 'Approved. Arrange a substitute.' },
  });
  await call('POST /api/v1/attendance/leave-requests/{id}/reject', {
    as: raviToken,
    params: { id: studentLeave.id },
    body: { note: 'Exam that day' },
  });
  await call('POST /api/v1/attendance/leave-requests/{id}/cancel', {
    as: jayaToken,
    params: { id: another.id },
  });
  await call('GET /api/v1/attendance/leave-requests', { as: admin, query: { branchId: KPHB } });

  // Devices.
  const device = await call('POST /api/v1/attendance/devices', {
    as: admin,
    body: { branchId: KPHB, name: 'Main gate', serialNo: 'ZK-KPHB-001', kind: 'FINGERPRINT' },
  });
  const iclock = await call('POST /api/v1/attendance/devices', {
    as: admin,
    record: false,
    body: {
      branchId: AMP,
      name: 'Staff room',
      serialNo: 'ESSL-AMP-1',
      kind: 'FACE',
      protocol: 'ICLOCK',
    },
  });
  await call('PATCH /api/v1/attendance/devices/{id}', {
    as: admin,
    params: { id: device.id },
    body: { name: 'Main gate (left)' },
  });
  await call('GET /api/v1/attendance/devices', { as: admin });
  await call('POST /api/v1/attendance/device-api/punches', {
    headers: { 'X-Device-Key': device.deviceKey },
    body: {
      punches: [
        { deviceUserId: '1001', punchedAt: at(TODAY, '09:04') },
        { deviceUserId: '1002', punchedAt: at(TODAY, '09:22') },
      ],
    },
  });
  await call('GET /api/v1/attendance/punches', {
    as: admin,
    query: { branchId: KPHB, state: 'UNMAPPED' },
  });
  await call('POST /api/v1/attendance/device-users', {
    as: admin,
    body: { branchId: KPHB, deviceUserId: '1001', person: 'STUDENT', studentId: students.Aarav.id },
  });
  const wrongMap = await call('POST /api/v1/attendance/device-users', {
    as: admin,
    record: false,
    body: { branchId: KPHB, deviceUserId: '9001', person: 'STAFF', userId: jaya.id },
  });
  await call('GET /api/v1/attendance/device-users', { as: admin, query: { branchId: KPHB } });
  if (wrongMap?.id)
    await call('DELETE /api/v1/attendance/device-users/{id}', {
      as: admin,
      params: { id: wrongMap.id },
    });
  await call('GET /iclock/cdata', { query: { SN: 'ESSL-AMP-1', options: 'all' } });
  await call('POST /api/v1/attendance/device-users', {
    as: sitaToken,
    record: false,
    body: { branchId: AMP, deviceUserId: '77', person: 'STAFF', userId: sita.id },
  });
  await call('POST /iclock/cdata', {
    query: { SN: 'ESSL-AMP-1', table: 'ATTLOG', Stamp: '1' },
    text: `77\t${YESTERDAY} 09:03:00\t0\t1\t0\t0\n77\t${YESTERDAY} 17:10:00\t1\t1\t0\t0\n`,
  });
  await call('GET /iclock/getrequest', { query: { SN: 'ESSL-AMP-1' } });
  await call('POST /iclock/devicecmd', {
    query: { SN: 'ESSL-AMP-1' },
    text: 'ID=1&Return=0&CMD=INFO',
  });
  await call('POST /api/v1/attendance/devices/{id}/new-key', {
    as: admin,
    params: { id: device.id },
  });
  const oldDevice = await call('POST /api/v1/attendance/devices', {
    as: admin,
    record: false,
    body: { branchId: KPHB, name: 'Old', serialNo: 'OLD-1', kind: 'FACE' },
  });
  await call('DELETE /api/v1/attendance/devices/{id}', { as: admin, params: { id: oldDevice.id } });
  void iclock;

  // Import.
  const admissionNos = Object.fromEntries(
    (
      await call('GET /api/v1/students', { as: admin, record: false, query: { branchId: KPHB } })
    ).items?.map?.((s) => [s.fullName, s.admissionNo]) ?? [],
  );
  const attendanceRows = [
    { admissionNo: admissionNos['Aarav Reddy'] ?? 'SV260001', date: schoolDay(3), status: 'P' },
    { admissionNo: admissionNos['Bhavya Sharma'] ?? 'SV260002', date: schoolDay(3), status: 'A' },
    { admissionNo: 'NOPE-1', date: schoolDay(3), status: 'P' },
  ];
  await call('POST /api/v1/attendance/imports', {
    as: admin,
    record: false,
    body: { branchId: KPHB, fileName: 'register.csv', dryRun: true, rows: attendanceRows },
  });
  const attImport = await call('POST /api/v1/attendance/imports', {
    as: admin,
    body: { branchId: KPHB, fileName: 'register.csv', dryRun: false, rows: attendanceRows },
  });
  await call('GET /api/v1/attendance/imports', { as: admin, query: { branchId: KPHB } });
  const attImportId =
    attImport?.importId ??
    attImport?.id ??
    (await call('GET /api/v1/attendance/imports', { as: admin, record: false }))[0]?.id;
  if (attImportId)
    await call('GET /api/v1/attendance/imports/{id}', { as: admin, params: { id: attImportId } });

  // Alerts, reports, dashboards.
  await call('POST /api/v1/attendance/alerts/run', { as: admin, query: { branchId: KPHB } });
  await call('GET /api/v1/attendance/alerts', { as: admin, query: { branchId: KPHB } });
  for (const [kind, query] of [
    ['daily', { branchId: KPHB, date: YESTERDAY }],
    ['monthly-register', { classId: A.id, month: MONTH }],
    ['student-percentage', { branchId: KPHB, from: `${MONTH}-01`, to: TODAY }],
    ['class-summary', { branchId: KPHB, date: YESTERDAY }],
    ['staff', { branchId: KPHB, month: MONTH }],
    ['defaulters', { branchId: KPHB, from: `${MONTH}-01`, to: TODAY }],
  ]) {
    await call('GET /api/v1/attendance/reports/{kind}', {
      as: admin,
      record: kind === 'daily',
      params: { kind },
      query,
    });
  }
  await call('GET /api/v1/attendance/reports/{kind}', {
    as: admin,
    record: false,
    params: { kind: 'daily' },
    query: { branchId: KPHB, date: YESTERDAY, format: 'csv' },
  });
  await call('GET /api/v1/attendance/dashboard', { as: admin });
  await call('GET /api/v1/super-admin/attendance/overview', { as: sa });

  // --- Evaluation -------------------------------------------------------------------------------
  const unitTest = await call('POST /api/v1/exam-types', {
    as: admin,
    body: { name: 'Unit test', code: 'UT', description: 'Monthly unit test', sortOrder: 1 },
  });
  const quarterly = await call('POST /api/v1/exam-types', {
    as: admin,
    record: false,
    body: { name: 'Quarterly', code: 'QTR', sortOrder: 2 },
  });
  const spareType = await call('POST /api/v1/exam-types', {
    as: admin,
    record: false,
    body: { name: 'Spare', code: 'SPR' },
  });
  await call('PATCH /api/v1/exam-types/{id}', {
    as: admin,
    params: { id: quarterly.id },
    body: { description: 'Quarterly examination (all subjects)' },
  });
  await call('DELETE /api/v1/exam-types/{id}', { as: admin, params: { id: spareType.id } });
  await call('GET /api/v1/exam-types', { as: admin });
  const scheme = await call('POST /api/v1/grading-schemes', {
    as: admin,
    body: {
      name: 'Board grades',
      isDefault: true,
      bands: [
        { grade: 'A1', minPercentage: 91, gradePoint: 10, remark: 'Outstanding' },
        { grade: 'A2', minPercentage: 81, gradePoint: 9 },
        { grade: 'B1', minPercentage: 71, gradePoint: 8 },
        { grade: 'B2', minPercentage: 61, gradePoint: 7 },
        { grade: 'C', minPercentage: 35, gradePoint: 5 },
        { grade: 'F', minPercentage: 0, gradePoint: 0, remark: 'Needs improvement' },
      ],
    },
  });
  const spareScheme = await call('POST /api/v1/grading-schemes', {
    as: admin,
    record: false,
    body: {
      name: 'Pass / fail',
      bands: [
        { grade: 'P', minPercentage: 35 },
        { grade: 'F', minPercentage: 0 },
      ],
    },
  });
  await call('PATCH /api/v1/grading-schemes/{id}', {
    as: admin,
    params: { id: scheme.id },
    body: { name: 'Board grades (2026)' },
  });
  await call('DELETE /api/v1/grading-schemes/{id}', { as: admin, params: { id: spareScheme.id } });
  await call('GET /api/v1/grading-schemes', { as: admin });
  await call('GET /api/v1/report-card-settings', { as: admin });
  await call('PUT /api/v1/report-card-settings', {
    as: admin,
    body: {
      title: 'Progress report',
      headerLine: 'Sri Vidya Junior College, KPHB, Hyderabad',
      footerNote: 'This is a computer-generated report card.',
      signatureLabels: ['Class teacher', 'Principal', 'Parent'],
    },
  });
  await call('PUT /api/v1/report-card-settings/logo', { as: admin, form: { file: png } });
  await call('GET /api/v1/report-card-settings/logo', { as: admin });

  await call('GET /api/v1/exams/subject-options', {
    as: admin,
    query: { classId: jrMpcReg, branchId: KPHB },
  });
  const chapterIds = (
    await call('GET /api/v1/subjects/{id}/chapters', {
      as: admin,
      record: false,
      params: { id: subj.MATH1A.id },
    })
  ).chapters.map((c) => c.id);
  const exam = await call('POST /api/v1/exams', {
    as: admin,
    body: {
      examTypeId: unitTest.id,
      academicYearId: year.id,
      name: 'Unit test 3 (November)',
      classId: jrMpcReg,
      branchId: KPHB,
      startsOn: '2026-11-16',
      endsOn: '2026-11-19',
      gradingSchemeId: scheme.id,
      subjects: [
        {
          subjectId: subj.MATH1A.id,
          maxMarks: 50,
          passMarks: 18,
          examDate: '2026-11-16',
          portion: 'Functions, Matrices',
          chapterIds: chapterIds.slice(0, 2),
        },
        { subjectId: subj.PHY.id, maxMarks: 50, passMarks: 18, examDate: '2026-11-17' },
        { subjectId: subj.CHE.id, maxMarks: 50, passMarks: 18, examDate: '2026-11-18' },
        { subjectId: subj.ENG.id, maxMarks: 50, passMarks: 18, examDate: '2026-11-19' },
      ],
    },
  });
  await call('PATCH /api/v1/exams/{id}', {
    as: admin,
    params: { id: exam.id },
    body: { name: 'Unit test 3 (November 2026)' },
  });
  await call('GET /api/v1/exams', { as: admin, query: { academicYearId: year.id } });
  await call('GET /api/v1/exams/{id}', { as: admin, params: { id: exam.id } });
  const sheet = await call('GET /api/v1/exams/{id}/marks', {
    as: jayaToken,
    params: { id: exam.id },
    query: { sectionId: A.id },
  });
  const sheetStudents = sheet.students ?? [];
  const marksFor = (i) => [38, 44, 29, 47][i % 4];
  await call('PUT /api/v1/exams/{id}/marks', {
    as: jayaToken,
    params: { id: exam.id },
    body: {
      sectionId: A.id,
      entries: sheetStudents.flatMap((s, i) =>
        [subj.MATH1A, subj.PHY, subj.CHE].map((sub, j) => ({
          studentId: s.studentId ?? s.id,
          subjectId: sub.id,
          status: i === 2 && j === 1 ? 'ABSENT' : 'PRESENT',
          ...(i === 2 && j === 1 ? {} : { marks: marksFor(i + j) }),
        })),
      ),
    },
  });
  // English marks by CSV upload (B section students too).
  const sheetB = await call('GET /api/v1/exams/{id}/marks', {
    as: admin,
    record: false,
    params: { id: exam.id },
    query: { sectionId: B.id },
  });
  const uploadRows = [...sheetStudents, ...(sheetB.students ?? [])].map((s, i) => ({
    'Admission No': s.admissionNo,
    ENG: String(30 + ((i * 7) % 20)),
  }));
  uploadRows.push({ 'Admission No': 'NOPE-9', ENG: '40' });
  await call('POST /api/v1/exams/{id}/marks/upload', {
    as: admin,
    record: false,
    params: { id: exam.id },
    body: { dryRun: true, fileName: 'english.csv', rows: uploadRows },
  });
  const upload = await call('POST /api/v1/exams/{id}/marks/upload', {
    as: admin,
    params: { id: exam.id },
    body: { dryRun: false, fileName: 'english.csv', rows: uploadRows },
  });
  await call('GET /api/v1/exams/{id}/uploads', { as: admin, params: { id: exam.id } });
  const uploadId =
    upload?.upload?.id ??
    (
      await call('GET /api/v1/exams/{id}/uploads', {
        as: admin,
        record: false,
        params: { id: exam.id },
      })
    )[0]?.id;
  if (uploadId)
    await call('GET /api/v1/marks-uploads/{id}', { as: admin, params: { id: uploadId } });
  await call('GET /api/v1/exams/{id}/results', {
    as: admin,
    params: { id: exam.id },
    query: { sectionId: A.id },
  });
  await call('POST /api/v1/exams/{id}/lock', { as: admin, params: { id: exam.id } });
  await call('POST /api/v1/exams/{id}/unlock', { as: admin, params: { id: exam.id } });
  await call('POST /api/v1/exams/{id}/lock', { as: admin, record: false, params: { id: exam.id } });
  await call('GET /api/v1/exams/{id}/report-cards/{studentId}', {
    as: admin,
    params: { id: exam.id, studentId: aarav.id },
  });
  await call('GET /api/v1/exams/{id}/report-cards', {
    as: admin,
    params: { id: exam.id },
    query: { sectionId: A.id },
  });
  await call('GET /api/v1/exams/{id}/overview', { as: admin, params: { id: exam.id } });
  await call('GET /api/v1/exam-overview', { as: admin, query: { academicYearId: year.id } });
  const draft = await call('POST /api/v1/exams', {
    as: admin,
    record: false,
    body: {
      examTypeId: quarterly.id,
      academicYearId: year.id,
      name: 'Draft quarterly',
      classId: jrMpcReg,
      startsOn: '2026-12-14',
      endsOn: '2026-12-18',
      subjects: [{ subjectId: subj.MATH1A.id, maxMarks: 75, passMarks: 26 }],
    },
  });
  await call('DELETE /api/v1/exams/{id}', { as: admin, params: { id: draft.id } });
  await call('DELETE /api/v1/report-card-settings/logo', { as: admin });

  // --- Portal (parent) ----------------------------------------------------------------------------
  const parent = await login('POST /api/v1/auth/login', 'srinivas.reddy@example.com', 'Parent@123');
  await call('GET /api/v1/portal/me', { as: parent });
  await call('GET /api/v1/portal/students/{id}', { as: parent, params: { id: aarav.id } });
  await call('GET /api/v1/portal/students/{id}/attendance', {
    as: parent,
    params: { id: aarav.id },
    query: { from: `${MONTH}-01`, to: TODAY },
  });
  await call('POST /api/v1/portal/students/{id}/leave-requests', {
    as: parent,
    params: { id: aarav.id },
    body: { fromDate: '2026-12-24', toDate: '2026-12-24', reason: 'Family function' },
  });
  await call('GET /api/v1/portal/students/{id}/exams', { as: parent, params: { id: aarav.id } });
  await call('GET /api/v1/portal/students/{id}/exams/{examId}', {
    as: parent,
    params: { id: aarav.id, examId: exam.id },
  });
  await call('GET /api/v1/portal/students/{id}/exams/{examId}/report-card', {
    as: parent,
    params: { id: aarav.id, examId: exam.id },
  });
  await call('GET /api/v1/portal/students/{id}/documents', {
    as: parent,
    params: { id: aarav.id },
  });
  await call('GET /api/v1/portal/students/{id}/documents/{docId}/file', {
    as: parent,
    params: { id: aarav.id, docId: doc.id },
  });

  // --- Promotion ------------------------------------------------------------------------------
  const preview = await call('GET /api/v1/promotions/preview', {
    as: admin,
    query: { branchId: KPHB, fromYearId: year.id, toYearId: nextYear.id },
  });
  const mapping = preview.rows.flatMap((row) =>
    row.suggestion?.kind === 'section'
      ? [{ fromSectionId: row.from.id, toSectionId: row.suggestion.sectionId }]
      : row.suggestion?.kind === 'complete'
        ? [{ fromSectionId: row.from.id, complete: true }]
        : [],
  );
  const promotion = await call('POST /api/v1/promotions', {
    as: admin,
    body: {
      branchId: KPHB,
      fromYearId: year.id,
      toYearId: nextYear.id,
      mapping: mapping.length ? mapping : [{ fromSectionId: A.id, toSectionId: SrA.id }],
      keepRollNumbers: true,
    },
  });
  await call('GET /api/v1/promotions', { as: admin, query: { branchId: KPHB } });
  const promotionId =
    promotion?.runId ??
    (
      await call('GET /api/v1/promotions', { as: admin, record: false, query: { branchId: KPHB } })
    )[0]?.id;
  if (promotionId)
    await call('POST /api/v1/promotions/{id}/undo', { as: admin, params: { id: promotionId } });

  // A student admitted without a section is placed in one later.
  const kiran = await call('POST /api/v1/students', {
    as: admin,
    record: false,
    body: {
      branchId: KPHB,
      admissionDate: '2026-12-01',
      fullName: 'Kiran Teja',
      dateOfBirth: '2010-05-05',
      gender: 'MALE',
    },
  });
  await call('POST /api/v1/students/{id}/enrolments', {
    as: admin,
    params: { id: kiran.id },
    body: { academicYearId: year.id, classId: A.id, rollNo: '40' },
  });

  // --- Two-factor login (super admins) -------------------------------------------------------
  const setup = await call('POST /api/v1/auth/two-factor/setup', { as: sa });
  await call('GET /api/v1/auth/two-factor/pending', { as: sa });
  await call('POST /api/v1/auth/two-factor/enable', {
    as: sa,
    body: { code: authenticator.generate(setup.secret) },
  });
  const saPassword = passwords.get(superEmail) ?? superPassword;
  await call('POST /api/v1/auth/super-admin/login', {
    body: { email: superEmail, password: saPassword },
    expect: 401,
  });
  await new Promise((r) => setTimeout(r, 31_000)); // a code is used once: wait for the next one
  const sa2 = (
    await call('POST /api/v1/auth/super-admin/login', {
      record: false,
      body: { email: superEmail, password: saPassword, code: authenticator.generate(setup.secret) },
    })
  ).accessToken;
  await new Promise((r) => setTimeout(r, 31_000));
  await call('POST /api/v1/auth/two-factor/disable', {
    as: sa2,
    body: { password: saPassword, code: authenticator.generate(setup.secret) },
  });

  // --- Audit, refusals, logout ----------------------------------------------------------------
  await call('GET /api/v1/audit-logs', { as: admin, query: { page: 1, pageSize: 3 } });
  await call('GET /api/v1/super-admin/audit-logs', { as: sa, query: { page: 1, pageSize: 3 } });
  await call('GET /api/v1/organization', { as: jayaToken, expect: 403 });
  await call('POST /api/v1/subjects', { as: admin, body: { name: '' }, expect: 400 });
  await call('GET /api/v1/students/{id}', {
    as: sitaToken,
    params: { id: aarav.id },
    expect: 404,
  });
  await call('GET /api/v1/auth/me', { as: 'not-a-token', expect: 401 });
  await call('POST /api/v1/auth/logout', { as: dtpToken });

  mkdirSync('docs/api', { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(samples, null, 2)}\n`);
  console.log(`Recorded ${Object.keys(samples).length} routes into ${OUT}.`);
  if (problems.length) {
    console.log(`\n${problems.length} calls answered unexpectedly:`);
    for (const p of problems) console.log(`  ${p}`);
  }
}

main().catch((error) => {
  console.error(error);
  mkdirSync('docs/api', { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(samples, null, 2)}\n`);
  console.log(`(partial) ${Object.keys(samples).length} routes recorded; problems so far:`);
  for (const p of problems) console.log(`  ${p}`);
  process.exit(1);
});
