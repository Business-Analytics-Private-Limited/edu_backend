/**
 * The API playground (playground.html): a side menu with the flows and their endpoints, and a desk
 * to edit and send one request. Its data is playground-data.json, made by scripts/api-collection.mjs.
 *
 * Two modes:
 *   Recorded     shows what the API answered in the sample run; nothing is sent.
 *   Live server  sends the request to the gateway that serves this page (/api/playground).
 * In live mode the ids of the sample run are replaced by the ids your server answered, so the
 * steps of a flow can be sent one after another without copying ids.
 *
 * "Organization setup" in the nav bar adds an organization with a form instead of JSON.
 *
 * Log in once (the ID card in the nav bar, or any login step): the bearer token then goes with every
 * request. Tokens and passwords stay in memory, so closing or reloading the page forgets them.
 */
{
  const $ = (id) => document.getElementById(id);
  // Opened as a file on disk (scripts/api-playground-file.mjs), the page calls the local backend.
  const API = location.protocol === 'file:' ? 'http://localhost:3000' : '';
  let data;
  let flow;
  let key; // the endpoint on the desk, or LOGIN
  let live = false;
  let answer = null; // the live answer on screen
  let shown = 0; // which recorded answer is on screen
  let sent = false;
  const LOGIN = 'login'; // the page to log in on, next to the endpoints
  const edits = {}; // what was typed, per flow and endpoint
  const done = new Set();
  const logins = new Map(); // email -> { token, kind, name, email, about, mustChange, password }
  let active = ''; // email of the login whose token is sent
  let picked = false; // chosen by hand (login page, Use, Send as): then it goes with every step
  const ids = new Map(); // id of the sample run -> id on this server

  /** Makes an element; text is always set as text, never as HTML. */
  function el(tag, props = {}, ...children) {
    const { on, data: set, ...rest } = props;
    const node = Object.assign(document.createElement(tag), rest);
    for (const [name, handler] of Object.entries(on ?? {})) node.addEventListener(name, handler);
    Object.assign(node.dataset, set ?? {});
    node.append(...children.filter((c) => c !== null && c !== undefined));
    return node;
  }
  const verbOf = (k) => k.split(' ')[0];
  const pathOf = (k) => k.split(' ')[1];
  const short = (k) => `${verbOf(k)} ${pathOf(k).replace('/api/v1', '')}`;
  const opOf = (k) => data.operations[k];
  const pretty = (value) => (typeof value === 'string' ? value : JSON.stringify(value, null, 2));

  // --- Ids: sample run -> this server ---------------------------------------------------------
  const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
  const liveRecords = {}; // id -> name and place, of every named record this server answered
  const liveIds = new Set(); // every id this server answered
  const last = {}; // what the last POST of a kind made here: { user: id, section: id, … }

  /** "users" and "/api/v1/users" -> "user". */
  const kindOf = (path) => path.split('/').at(-1).replace(/s$/, '');

  /** Remembers the ids and named records of a live answer (as api-samples.mjs does for its run). */
  function rememberRecords(value) {
    if (Array.isArray(value)) return value.forEach(rememberRecords);
    if (!value || typeof value !== 'object') return;
    Object.values(value).forEach(rememberRecords);
    const { id, code, admissionNo, email, name, parentId, branchId, level } = value;
    if (typeof id !== 'string' || !(code ?? admissionNo ?? email ?? name)) return;
    for (const [field, v] of Object.entries({
      code,
      admissionNo,
      email,
      name,
      parentId,
      branchId,
      level,
    }))
      if (v !== undefined && v !== null) (liveRecords[id] ??= {})[field] ??= v; // the first name, before later edits
  }

  /** What names a record and what it is under: "4:A < 3:GEN < 2:MPC < 1:JR < :KPHB". */
  function labelOf(records, id) {
    const r = records[id];
    if (!r) return '';
    const own = `${r.level ?? ''}:${r.code ?? r.admissionNo ?? r.email ?? r.name}`;
    return [own, labelOf(records, r.parentId), labelOf(records, r.branchId)]
      .filter(Boolean)
      .join(' < ');
  }

  /** The id on this server: the record with the same name and place, else the one of the same step. */
  function liveIdOf(id) {
    const label = labelOf(data.records, id);
    const same = label && Object.keys(liveRecords).filter((x) => labelOf(liveRecords, x) === label);
    return (same && same.at(-1)) || ids.get(id) || id;
  }

  /**
   * Fills the "@…" values of a flow's `fill`: "@last:section" is what was made last here,
   * "@REG/MPC/SR" the structure item with that code under those codes.
   */
  function resolveFill(value) {
    if (Array.isArray(value)) return value.map(resolveFill);
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveFill(v)]));
    if (typeof value !== 'string' || !value.startsWith('@')) return value;
    if (value.startsWith('@last:')) return last[value.slice(6)] ?? value;
    if (value === '@schoolday') {
      const yesterday = addDays(today(), -1);
      return new Date(yesterday).getUTCDay() === 0 ? addDays(yesterday, -1) : yesterday;
    }
    const codes = (id) =>
      liveRecords[id]
        ? [liveRecords[id].code, codes(liveRecords[id].parentId)].filter(Boolean).join('/')
        : '';
    return Object.keys(liveRecords).find((id) => codes(id) === value.slice(1)) ?? value;
  }
  const translate = (text) => (live ? text.replace(UUID, liveIdOf) : text);

  // --- Dates: around the sample run -> around today ---------------------------------------------
  const addDays = (date, n) =>
    new Date(Date.parse(date) + n * 86_400_000).toISOString().slice(0, 10);
  const today = () => new Date().toLocaleDateString('en-CA');

  /** Moves dates near the sample run by whole weeks, so "yesterday" is a recent day here too. */
  function moveDates(text) {
    const weeks = Math.floor(
      (Date.parse(today()) - Date.parse(data.recordedOn)) / (7 * 86_400_000),
    );
    return text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (date) => {
      const away = (Date.parse(date) - Date.parse(data.recordedOn)) / 86_400_000;
      return away >= -14 && away <= 30 ? addDays(date, weeks * 7) : date;
    });
  }
  const unknownIds = (text) => (text.match(UUID) ?? []).filter((id) => !liveIds.has(id));

  /**
   * In lists (subjects, marks of students), leaves out what does not exist on this server yet, as
   * long as something is left.
   */
  function withoutUnknown(value) {
    if (Array.isArray(value)) {
      const known = value.filter((item) => !unknownIds(JSON.stringify(item)).length);
      return known.length ? known : value.map(withoutUnknown);
    }
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withoutUnknown(v)]));
  }

  /** Walks the recorded and the live answer side by side and remembers which id became which. */
  function learnIds(recorded, actual) {
    if (typeof recorded === 'string' && typeof actual === 'string') {
      if (recorded.match(UUID)?.[0] === recorded && actual.match(UUID)?.[0] === actual)
        ids.set(recorded, actual);
      return;
    }
    if (Array.isArray(recorded) && Array.isArray(actual)) {
      // Rows are matched by what names them, because the order may differ.
      const nameOf = (row) => row && (row.code ?? row.admissionNo ?? row.email ?? row.name);
      for (const row of recorded) {
        const name = nameOf(row);
        const same = name ? actual.filter((other) => nameOf(other) === name) : [];
        if (same.length === 1) learnIds(row, same[0]);
      }
      return;
    }
    if (recorded && actual && typeof recorded === 'object' && typeof actual === 'object')
      for (const name of Object.keys(recorded)) learnIds(recorded[name], actual[name]);
  }

  // --- The request on the desk ------------------------------------------------------------------
  function sampleOf(k) {
    const { samples } = opOf(k);
    return samples.find((s) => s.response.status < 400) ?? samples[0];
  }

  /** The values of the form as recorded: path and query parameters, body, form fields. */
  function startValues(k) {
    const op = opOf(k);
    const request = sampleOf(k)?.request ?? { path: pathOf(k) };
    const [path, query = ''] = request.path.split('?');
    const names = [...pathOf(k).matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    const found = path.match(new RegExp(`^${pathOf(k).replace(/\{\w+\}/g, '([^/]+)')}$`));
    const values = {};
    names.forEach((name, i) => (values[name] = found ? decodeURIComponent(found[i + 1]) : ''));
    const asked = new URLSearchParams(query);
    for (const p of op.params) if (p.in === 'query') values[p.name] = asked.get(p.name) ?? '';
    let body = request.body;
    if (live) {
      for (const name of Object.keys(values)) values[name] = moveDates(values[name]);
      if (flow.fill[k]) body = resolveFill(flow.fill[k]);
      // An id in the path this server doesn't know: what was made last of that kind (a user, an import).
      for (const [, before, name] of pathOf(k).matchAll(/([^/]+)\/\{(\w+)\}/g))
        if (unknownIds(translate(values[name])).length)
          values[name] = last[kindOf(before)] ?? values[name];
      const password = logins.get(active)?.password;
      if (k.endsWith('/auth/change-password') && password)
        body = { currentPassword: password, newPassword: `${password}-New1` };
      if (body && !request.text)
        body = withoutUnknown(JSON.parse(moveDates(translate(JSON.stringify(body)))));
    }
    return {
      values,
      body: request.text ?? (body === undefined ? null : JSON.stringify(body, null, 2)),
      isText: request.text !== undefined,
      form: request.form ?? null,
    };
  }
  const place = () => `${flow.id} ${key}`;
  const current = () => (edits[place()] ??= startValues(key));

  function urlOf(state) {
    const path = pathOf(key).replace(/\{(\w+)\}/g, (_, name) =>
      encodeURIComponent(translate(state.values[name] ?? '')),
    );
    const query = new URLSearchParams();
    for (const p of opOf(key).params)
      if (p.in === 'query' && state.values[p.name])
        query.set(p.name, translate(state.values[p.name]));
    return query.size ? `${path}?${query}` : path;
  }

  const isPublic = () => opOf(key).access.startsWith('Anyone');
  const needsDeviceKey = () => key.includes('/device-api/');
  const needsToken = () => !isPublic() && !needsDeviceKey() && pathOf(key).startsWith('/api/');

  /** The kind of person an endpoint is for; null when any login will do. */
  function kindNeeded() {
    const { access } = opOf(key);
    if (access.includes('super admin')) return 'super_admin';
    if (access.startsWith('Parent')) return 'portal';
    return access.startsWith('Any logged-in') ? null : 'staff';
  }

  /**
   * The login sent with this step: the active one. Two exceptions, when the other person is logged in
   * too: a step for another kind of person (a super admin's step while a staff user is active), and,
   * when nobody was picked by hand, the person of the sample run, so a flow can be sent in one go.
   */
  function loginFor() {
    if (!needsToken()) return undefined;
    const now = logins.get(active);
    const same = logins.get(sampleOf(key)?.request.as);
    if (!picked && same && !key.includes('/auth/')) return same;
    const kind = kindNeeded();
    if (!now || !kind || now.kind === kind) return now;
    return [...logins.values()].reverse().find((p) => p.kind === kind) ?? now;
  }

  // --- Logging in ----------------------------------------------------------------------------------
  /** Keeps the token of a login answer; from now on it is sent with every request. */
  function rememberLogin({ accessToken, user }, password) {
    logins.delete(user.email); // so the last login comes last
    logins.set(user.email, {
      token: accessToken,
      kind: user.type === 'super_admin' ? user.type : user.kind === 'staff' ? 'staff' : 'portal',
      name: user.name,
      email: user.email,
      about:
        user.type === 'super_admin'
          ? 'Platform super admin'
          : [user.roleNames?.join(', ') || 'Portal login', user.organization?.name]
              .filter(Boolean)
              .join(' at '),
      mustChange: user.mustChangePassword,
      password,
    });
    active = user.email;
    picked = key === LOGIN;
    for (const at of Object.keys(edits)) if (at.endsWith('/auth/change-password')) delete edits[at];
  }

  function forgetLogin(email) {
    logins.delete(email);
    if (active === email) active = [...logins.keys()].at(-1) ?? '';
  }

  /** Calls the API for the login page: { ok, status, body }. */
  async function call(method, path, body, token) {
    try {
      const res = await fetch(API + path, {
        method,
        headers: {
          ...(body && { 'Content-Type': 'application/json' }),
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: body && JSON.stringify(body),
      });
      return { ok: res.ok, status: res.status, body: await res.json().catch(() => ({})) };
    } catch (error) {
      return { ok: false, status: 0, body: { message: `No answer: ${error.message}` } };
    }
  }

  // --- Sending -----------------------------------------------------------------------------------
  /** Remembers what a successful answer brought: ids, names, and what was made last. */
  function learnFrom(k, body) {
    done.add(k);
    for (const id of JSON.stringify(body ?? '').match(UUID) ?? []) liveIds.add(id);
    const made = body?.guardianId ?? body?.id ?? body?.run?.id ?? body?.runId;
    if (verbOf(k) === 'POST' && made) last[kindOf(pathOf(k))] = made;
    rememberRecords(body);
    learnIds(sampleOf(k)?.response.body, body);
  }

  async function send() {
    sent = true;
    const state = current();
    if (!live) {
      done.add(key);
      return draw();
    }
    const init = { method: verbOf(key), headers: {} };
    const login = loginFor();
    if (login) init.headers.Authorization = `Bearer ${login.token}`;
    if (needsDeviceKey()) init.headers['X-Device-Key'] = $('deviceKey').value;
    if (state.form) {
      init.body = new FormData();
      for (const [name, value] of Object.entries(state.form)) {
        if (!String(value).startsWith('<file')) init.body.append(name, translate(String(value)));
        else if ($(`file-${name}`).files[0]) init.body.append(name, $(`file-${name}`).files[0]);
      }
    } else if (state.body !== null) {
      init.headers['Content-Type'] = state.isText ? 'text/plain' : 'application/json';
      init.body = translate(state.body);
    }
    const asked = key;
    $('send').disabled = true;
    $('send').textContent = 'Sending…';
    const startedAt = performance.now();
    try {
      const res = await fetch(API + urlOf(state), init);
      const type = res.headers.get('content-type') ?? '';
      answer = { status: res.status, ms: Math.round(performance.now() - startedAt) };
      if (type.includes('json')) answer.body = await res.json();
      else if (type.startsWith('text/')) answer.body = await res.text();
      else {
        const blob = await res.blob();
        answer.file = {
          url: URL.createObjectURL(blob),
          type: type || 'no content',
          size: blob.size,
        };
      }
      if (res.ok) {
        learnFrom(asked, answer.body);
        if (answer.body?.accessToken) rememberLogin(answer.body, JSON.parse(state.body).password); // later steps go as this person
        if (login && asked.endsWith('/auth/logout')) forgetLogin(login.email);
        if (login && asked.endsWith('/auth/change-password')) {
          login.mustChange = false;
          login.password = JSON.parse(state.body).newPassword;
        }
      }
    } catch (error) {
      answer = { status: 0, body: `No answer from the server: ${error.message}` };
    }
    if (asked === key) draw();
  }

  /** The request as a cURL command, for a terminal or Postman's import. */
  function curl() {
    const state = current();
    const quote = (text) => `'${String(text).replace(/'/g, `'\\''`)}'`;
    const base = live && !API ? location.origin : 'http://localhost:3000';
    const parts = [`curl -X ${verbOf(key)} ${quote(base + urlOf(state))}`];
    if (needsToken())
      parts.push(`-H 'Authorization: Bearer ${(live && loginFor()?.token) || '<token>'}'`);
    if (needsDeviceKey()) parts.push(`-H 'X-Device-Key: <device key>'`);
    if (state.form)
      for (const [name, value] of Object.entries(state.form))
        parts.push(
          String(value).startsWith('<file')
            ? `-F ${quote(`${name}=@${String(value).slice(6, -1)}`)}`
            : `--form-string ${quote(`${name}=${value}`)}`,
        );
    else if (state.body !== null) {
      parts.push(`-H 'Content-Type: ${state.isText ? 'text/plain' : 'application/json'}'`);
      parts.push(`--data-binary ${quote(translate(state.body))}`);
    }
    return parts.join(' \\\n  ');
  }

  /** The request as JavaScript, to paste into a frontend's server code. */
  function javascript() {
    const state = current();
    const base = live && !API ? location.origin : 'http://localhost:3000';
    const headers = [];
    if (needsToken()) headers.push('    Authorization: `Bearer ${accessToken}`,');
    if (needsDeviceKey()) headers.push("    'X-Device-Key': deviceKey,");
    const lines = [];
    let body = '';
    if (state.form) {
      lines.push('const form = new FormData();');
      for (const [name, value] of Object.entries(state.form))
        lines.push(
          `form.append('${name}', ${String(value).startsWith('<file') ? 'file' : JSON.stringify(translate(String(value)))});`,
        );
      body = '  body: form,';
    } else if (state.body !== null) {
      headers.push(`    'Content-Type': '${state.isText ? 'text/plain' : 'application/json'}',`);
      const text = translate(state.body);
      body = state.isText
        ? `  body: ${JSON.stringify(text)},`
        : `  body: JSON.stringify(${text.replace(/\n/g, '\n  ')}),`;
    }
    const binary = sampleOf(key).response.body?.binary;
    const isText = typeof sampleOf(key).response.body === 'string';
    return [
      ...lines,
      `const response = await fetch(${JSON.stringify(base + urlOf(state))}, {`,
      `  method: '${verbOf(key)}',`,
      ...(headers.length ? ['  headers: {', ...headers, '  },'] : []),
      ...(body ? [body] : []),
      '});',
      `const answer = await response.${binary ? 'blob' : isText ? 'text' : 'json'}();`,
      'if (!response.ok) throw new Error(`The API answered ${response.status}`);',
    ].join('\n');
  }

  // --- The side menu ---------------------------------------------------------------------------------
  const menuItems = []; // every endpoint of the menu: { f, k, row, button }

  function endpointButton(f, k, number = '') {
    const verb = el('b', { className: verbOf(k) }, verbOf(k));
    return el(
      'button',
      { className: `end ${verbOf(k)}`, title: short(k), on: { click: () => openStep(k, f, true) } },
      el('span', { className: 'n' }, String(number)),
      el('span', {}, opOf(k).summary),
      el('small', {}, verb),
    );
  }

  /** Main header: the flow. Sub headers: its steps, and the other endpoints of the same area. */
  function buildMenu() {
    const rows = (f, keys, numbered) =>
      keys.map((k, i) => {
        const button = endpointButton(f, k, numbered ? i + 1 : '');
        const row = el('li', {}, button);
        menuItems.push({ f, k, row, button, number: numbered ? String(i + 1) : '' });
        return row;
      });
    for (const f of data.flows) {
      f.count = el('span', { className: 'count' });
      f.more = el(
        'details',
        { className: 'more' },
        el('summary', { className: 'sub' }, `More endpoints (${f.also.length})`),
        el('ul', {}, ...rows(f, f.also, false)),
      );
      f.group = el(
        'details',
        { className: 'flow', data: { flow: f.id } },
        el('summary', {}, el('span', {}, f.title), f.count),
        el(
          'div',
          { className: 'in' },
          el('p', { className: 'sub' }, 'Steps in order'),
          el('ol', {}, ...rows(f, f.steps, true)),
          f.more,
        ),
      );
    }
    drawTree();
  }

  /** The flows, or what the search finds, under the flow it belongs to. */
  function drawTree() {
    const words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return $('tree').replaceChildren(...data.flows.map((f) => f.group));
    const seen = new Set();
    const groups = data.flows.map((f) => {
      const hits = [...f.steps, ...f.also].filter(
        (k) =>
          !seen.has(k) && words.every((w) => `${k} ${opOf(k).summary}`.toLowerCase().includes(w)),
      );
      hits.forEach((k) => seen.add(k));
      return hits.length
        ? [el('p', { className: 'sub' }, f.title), ...hits.map((k) => endpointButton(f, k))]
        : [];
    });
    $('tree').replaceChildren(
      el(
        'p',
        { className: 'sub', role: 'status' },
        seen.size
          ? `${seen.size} ${seen.size === 1 ? 'endpoint' : 'endpoints'} found`
          : 'Nothing found. Try a shorter word, such as “exam”.',
      ),
      ...groups.flat(),
    );
  }

  /** Marks the open endpoint, the ones already sent, and how far each flow is. */
  function markMenu() {
    for (const { f, k, row, button, number } of menuItems) {
      button.ariaCurrent = String(k === key && f === flow);
      row.className = done.has(k) ? 'done' : '';
      button.firstChild.textContent = done.has(k) ? '✓' : number;
    }
    for (const f of data.flows) {
      const sentSteps = f.steps.filter((k) => done.has(k)).length;
      f.count.textContent = sentSteps
        ? `${sentSteps} of ${f.steps.length}`
        : `${f.steps.length} steps`;
    }
  }

  /** The ID card in the nav bar: whose token is sent. */
  function drawPass() {
    const login = logins.get(active);
    const initials = (login?.name ?? '?')
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0])
      .join('');
    $('pass').replaceChildren(
      el('span', { className: 'face', ariaHidden: 'true' }, initials),
      el(
        'span',
        {},
        el('b', {}, login ? login.name : 'Log in'),
        el('small', {}, login ? login.about : 'Get a bearer token'),
      ),
    );
    if (login) $('pass').title = 'Switch, log out or copy the token';
    else $('pass').removeAttribute('title');
  }

  // --- The desk ----------------------------------------------------------------------------------------
  function draw() {
    const focused = document.activeElement?.id; // drawing again must not lose the keyboard's place
    markMenu();
    drawPass();
    if (key === LOGIN) drawLogin();
    else drawDesk();
    if (focused && document.activeElement?.id !== focused)
      $(focused)?.focus({ preventScroll: true });
  }

  function drawDesk() {
    const op = opOf(key);
    const step = flow.steps.indexOf(key);
    $('desk').replaceChildren(
      ...[
        el(
          'p',
          { className: 'where' },
          step < 0 ? flow.title : `${flow.title}: step ${step + 1} of ${flow.steps.length}`,
        ),
        el('h1', { id: 'title', tabIndex: -1 }, op.summary),
        el(
          'div',
          { className: `line ${verbOf(key)}` },
          el('span', { className: 'verb' }, verbOf(key)),
          el('span', { className: 'path' }, pathOf(key)),
        ),
        step === 0 ? el('p', { className: 'about' }, `${flow.who}. ${flow.about}`) : null,
        el(
          'p',
          { className: 'soft' },
          `Who may call: ${op.access || 'the device, by its serial number'}. Answered by the ${op.service} service.${op.note ? ` ${op.note}` : ''}`,
        ),
        el('div', { className: 'pair' }, requestPart(), answerPart()),
        op.fields.length ? fieldTable(op.fields) : null,
        nextPart(),
      ].filter(Boolean),
    );
  }

  /** A button that copies text and says so. */
  function copyButton(label, text) {
    const button = el(
      'button',
      {
        on: {
          click: async () => {
            try {
              await navigator.clipboard.writeText(text());
              button.textContent = 'Copied';
            } catch {
              button.textContent = 'Could not copy';
            }
            setTimeout(() => (button.textContent = label), 1500);
          },
        },
      },
      label,
    );
    return button;
  }

  /** JSON with its names, texts and numbers in color. Very long answers stay plain. */
  function jsonView(value) {
    const text = pretty(value);
    const pre = el('pre', { tabIndex: 0 });
    if (typeof value === 'string' || text.length > 100_000) {
      pre.textContent = text;
      return pre;
    }
    let from = 0;
    for (const m of text.matchAll(
      /("(?:\\.|[^"\\])*")(\s*:)?|\b(?:true|false|null)\b|-?\b\d[\d.eE+-]*/g,
    )) {
      const kind = m[2] ? 'k' : m[1] ? 's' : 'v';
      pre.append(text.slice(from, m.index), el('span', { className: kind }, m[1] ?? m[0]));
      from = m.index + (m[1] ?? m[0]).length;
    }
    pre.append(text.slice(from));
    return pre;
  }

  // --- The login page ------------------------------------------------------------------------------------
  const LOGIN_WAYS = {
    user: { label: 'Staff, parent or student', path: '/api/v1/auth/login' },
    admin: { label: 'Super admin', path: '/api/v1/auth/super-admin/login' },
    paste: { label: 'Paste a token', path: '/api/v1/auth/me' },
  };
  let way = 'user';
  let loginNote = null; // what the last try answered: { bad, text }
  let askCode = false; // a super admin with two-step login
  const typed = {}; // email, password, …, kept while the page is drawn again

  function loginField(name, label, props = {}) {
    return el(
      'label',
      { className: 'field' },
      label,
      el('input', {
        id: `login-${name}`,
        value: typed[name] ?? '',
        ...props,
        on: {
          input: (e) => (typed[name] = e.target.value),
          keydown: (e) => {
            if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) $('login').click();
          },
        },
      }),
    );
  }

  function drawLogin() {
    if (!live && way === 'paste') way = 'user';
    const path = LOGIN_WAYS[way].path;
    const sample = opOf(`POST ${LOGIN_WAYS.user.path}`).samples[0].request.body;
    const passwordType = { type: 'password', autocomplete: 'off' };
    const form = el('section', {}, el('h2', {}, 'Log in as'));
    form.append(
      el(
        'div',
        { className: 'mode', role: 'group', ariaLabel: 'Who logs in' },
        ...Object.entries(LOGIN_WAYS)
          .filter(([id]) => live || id !== 'paste')
          .map(([id, { label }]) =>
            el(
              'button',
              {
                id: `way-${id}`,
                ariaPressed: String(id === way),
                on: { click: () => ((way = id), (loginNote = null), (askCode = false), draw()) },
              },
              label,
            ),
          ),
      ),
      el(
        'div',
        { className: `line ${way === 'paste' ? 'GET' : 'POST'}`, style: 'margin-top:16px' },
        el('span', { className: 'verb' }, way === 'paste' ? 'GET' : 'POST'),
        el('span', { className: 'path' }, path),
      ),
    );
    if (!live)
      form.append(
        el(
          'p',
          { className: 'msg' },
          'With recorded answers nobody really logs in: you get the sample person and a sample token.',
        ),
      );
    else if (way === 'paste')
      form.append(
        loginField('token', 'Bearer token', { ...passwordType, placeholder: 'eyJhbGciOi…' }),
      );
    else
      form.append(
        loginField('email', 'Email', {
          type: 'email',
          autocomplete: 'off',
          placeholder: way === 'admin' ? 'superadmin@eduplatform.local' : sample.email,
        }),
        loginField('password', 'Password', passwordType),
      );
    if (askCode)
      form.append(
        loginField('code', '6-digit code of the authenticator app', { inputMode: 'numeric' }),
      );
    form.append(
      el(
        'p',
        { role: 'alert', className: `msg ${loginNote?.bad ? 'err' : 'ok'}` },
        loginNote?.text ?? '',
      ),
      el(
        'button',
        { id: 'login', className: 'go', on: { click: logIn } },
        way === 'paste' ? 'Use this token' : 'Log in',
      ),
    );
    $('desk').replaceChildren(
      el('h1', { id: 'title', tabIndex: -1 }, 'Log in once, then call any endpoint'),
      el(
        'p',
        {},
        'The login answers with a JWT access token. The playground keeps it and sends it as the bearer token with every request, until you log out or close the page.',
      ),
      el('div', { className: 'pair' }, form, peoplePart()),
    );
  }

  /** The logins kept so far, and the token in use. */
  function peoplePart() {
    const part = el('section', {}, el('h2', {}, 'Logged in here'));
    const login = logins.get(active);
    if (!login) {
      part.append(
        el(
          'p',
          { className: 'msg empty' },
          'Nobody yet. You can log in as several people and switch between them, for example an admin and a parent.',
        ),
      );
      return part;
    }
    part.append(
      el(
        'ul',
        { className: 'people' },
        ...[...logins.values()].map((p) =>
          el(
            'li',
            {},
            el(
              'p',
              {},
              el('strong', {}, p.name),
              el('br'),
              el('span', { className: 'soft' }, p.about),
            ),
            p === login
              ? el('span', { className: 'ok' }, 'In use')
              : el(
                  'button',
                  {
                    ariaLabel: `Use the token of ${p.name}`,
                    on: { click: () => ((active = p.email), (picked = true), draw()) },
                  },
                  'Use',
                ),
            el(
              'button',
              { ariaLabel: `Log out ${p.name}`, on: { click: () => logOut(p) } },
              'Log out',
            ),
          ),
        ),
      ),
    );
    if (login.mustChange && live)
      part.append(
        el(
          'p',
          { className: 'msg err' },
          `The password of ${login.name} is temporary. Until it is changed, the API refuses everything else.`,
        ),
        login.password
          ? ''
          : loginField('oldPassword', 'Temporary password', {
              type: 'password',
              autocomplete: 'off',
            }),
        loginField('newPassword', 'New password (at least 10 characters, a letter and a digit)', {
          type: 'password',
          autocomplete: 'new-password',
        }),
        el('p', { id: 'changeNote', className: 'msg err', role: 'alert' }),
        el(
          'button',
          { id: 'change', className: 'go', on: { click: () => changePassword(login) } },
          'Change password',
        ),
      );
    const until = expiryOf(login.token);
    part.append(
      el('h2', { style: 'margin-top:20px' }, 'Sent with every request'),
      el('pre', { className: 'token' }, `Authorization: Bearer ${shortToken(login.token)}`),
      until ? el('p', { className: 'msg', style: 'margin-top:8px' }, `Valid until ${until}.`) : '',
      el(
        'div',
        { className: 'acts' },
        live ? copyButton('Copy token', () => login.token) : '',
        el(
          'button',
          { on: { click: () => openStep(lastKey ?? flow.steps[0], flow, true) } },
          'Go to the endpoints',
        ),
      ),
    );
    return part;
  }

  const shortToken = (token) =>
    token.length > 40 ? `${token.slice(0, 18)}…${token.slice(-6)}` : token;

  /** When the token ends, read from the token itself; '' for a sample token. */
  function expiryOf(token) {
    try {
      const { exp } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      return new Date(exp * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    } catch {
      return '';
    }
  }

  async function logIn() {
    const { path } = LOGIN_WAYS[way];
    if (!live) {
      rememberLogin(opOf(`POST ${path}`).samples[0].response.body);
      loginNote = { text: `Logged in as ${logins.get(active).name}, with the sample token.` };
      return draw();
    }
    $('login').disabled = true;
    const token = (typed.token ?? '').trim().replace(/^Bearer\s+/i, '');
    const { email, password, code } = typed;
    const res =
      way === 'paste'
        ? await call('GET', path, undefined, token)
        : await call('POST', path, { email, password, ...(askCode && { code }) });
    if (res.ok) {
      rememberLogin(way === 'paste' ? { accessToken: token, user: res.body } : res.body, password);
      loginNote = { text: `Logged in as ${logins.get(active).name}. The token is in use.` };
      askCode = false;
      for (const name of Object.keys(typed)) delete typed[name];
      forgetUntouched();
    } else {
      askCode ||= !!res.body.twoFactorRequired;
      loginNote = { bad: true, text: [res.body.message].flat().join('. ') };
      if (way === 'paste' && res.status === 401)
        loginNote.text = 'The server does not accept this token. Check that all of it was copied.';
    }
    draw();
  }

  async function logOut(login) {
    if (live) await call('POST', '/api/v1/auth/logout', undefined, login.token);
    forgetLogin(login.email);
    loginNote = { text: `${login.name} is logged out.` };
    draw();
  }

  async function changePassword(login) {
    const newPassword = typed.newPassword ?? '';
    // With a pasted token the old password isn't known here, so the page asks for it.
    const body = { currentPassword: login.password ?? typed.oldPassword ?? '', newPassword };
    const res = await call('POST', '/api/v1/auth/change-password', body, login.token);
    if (!res.ok) {
      $('changeNote').textContent = [res.body.message].flat().join('. ');
      return;
    }
    login.mustChange = false;
    login.password = newPassword;
    delete typed.newPassword;
    delete typed.oldPassword;
    loginNote = { text: 'Password changed. Every endpoint is open to this login now.' };
    draw();
  }

  // --- The request and its answer -------------------------------------------------------------------------
  /** Switches between the people logged in, for this and every later request. */
  function personPicker(login) {
    const pick = el(
      'select',
      {
        id: 'sendAs',
        ariaLabel: 'Send as',
        on: { change: (e) => ((active = e.target.value), (picked = true), draw()) },
      },
      ...[...logins.values()].map((p) => el('option', { value: p.email }, `${p.name}, ${p.about}`)),
    );
    pick.value = login.email;
    return pick;
  }

  /** Which token goes with this request, and a way to change it. */
  function tokenPart() {
    const login = loginFor();
    const kind = kindNeeded();
    const wrong = login && kind && login.kind !== kind;
    const who = {
      super_admin: 'a super admin',
      staff: 'a staff user',
      portal: 'a parent or student',
    };
    const sampleAs = sampleOf(key)?.request.as;
    return el(
      'div',
      { className: 'with' },
      el(
        'p',
        {},
        login
          ? `Sent as ${login.name}`
          : live
            ? el('span', { className: 'err' }, 'Log in first: this endpoint needs a token')
            : `Needs a bearer token. In the sample run: ${sampleAs ?? 'nobody'}`,
        login ? el('code', {}, `Bearer ${shortToken(login.token)}`) : null,
        wrong
          ? el('span', { className: 'err' }, `This endpoint is for ${who[kind]}. Log in as one.`)
          : null,
      ),
      logins.size > 1 ? personPicker(login) : null,
      el('button', { on: { click: openLogin } }, login ? 'Logins' : 'Log in'),
    );
  }

  /** A list for a parameter with fixed values, else a text field; an empty one shows an example. */
  function paramInput(p, state) {
    const props = {
      id: `param-${p.name}`,
      on: { input: (e) => ((state.values[p.name] = e.target.value), (state.typed = true)) },
    };
    const value = translate(state.values[p.name] ?? '');
    if (!p.values)
      return el('input', {
        ...props,
        value,
        autocomplete: 'off',
        placeholder: p.example ? `e.g. ${translate(p.example)}` : '',
      });
    const list = el(
      'select',
      props,
      el('option', { value: '' }, 'Not set'),
      ...p.values.map((v) => el('option', { value: v }, v)),
    );
    list.value = value;
    return list;
  }

  function requestPart() {
    const op = opOf(key);
    const state = current();
    const part = el('section', {}, el('h2', {}, 'Request'));
    if (needsToken()) part.append(tokenPart());
    if (needsDeviceKey())
      part.append(
        el(
          'label',
          { className: 'field' },
          'Device key (shown once when the device is added)',
          el('input', { id: 'deviceKey', autocomplete: 'off' }),
        ),
      );
    if (op.params.length)
      part.append(
        el(
          'div',
          { className: 'params' },
          ...op.params.map((p) =>
            el(
              'label',
              { className: 'field' },
              `${p.name} `,
              el(
                'small',
                {},
                p.in === 'path'
                  ? 'in the path'
                  : `${p.required ? 'required' : 'optional'}${p.note ? `. ${p.note}` : ''}`,
              ),
              paramInput(p, state),
            ),
          ),
        ),
      );
    if (state.form)
      for (const [name, value] of Object.entries(state.form)) {
        const isFile = String(value).startsWith('<file');
        part.append(
          el(
            'label',
            { className: 'field' },
            `${name} `,
            el('small', {}, isFile ? `file, e.g. ${String(value).slice(6, -1)}` : 'form field'),
            isFile
              ? el('input', { id: `file-${name}`, type: 'file', disabled: !live })
              : el('input', {
                  id: `form-${name}`,
                  value: translate(String(value)),
                  on: {
                    input: (e) => {
                      state.form = { ...state.form, [name]: e.target.value };
                      state.typed = true;
                    },
                  },
                }),
          ),
        );
      }
    if (state.body !== null)
      part.append(
        el(
          'label',
          { className: 'field' },
          state.isText ? 'Body (text)' : 'Body (JSON)',
          el('textarea', {
            id: 'body',
            value: translate(state.body),
            spellcheck: false,
            rows: Math.min(24, state.body.split('\n').length + 1),
            on: {
              input: (e) => {
                state.body = e.target.value;
                state.typed = true;
                checkBody();
              },
            },
          }),
        ),
        el('p', { id: 'bodyError', className: 'msg err', role: 'alert' }),
      );
    part.append(
      el(
        'p',
        { className: 'msg' },
        op.params.length || state.form || state.body !== null
          ? 'Filled in with example data. Change anything you like.'
          : 'This call needs no values.',
      ),
    );
    const all = urlOf(state) + (state.body ?? '') + JSON.stringify(state.form ?? '');
    if (live && unknownIds(translate(all)).length)
      part.append(
        el(
          'p',
          { className: 'msg err' },
          'Some ids are still from the sample run. Send the steps (or lists) before this one, or type your own ids.',
        ),
      );
    part.append(
      el(
        'div',
        { className: 'acts' },
        el(
          'button',
          { id: 'send', className: 'go', title: 'Ctrl + Enter', on: { click: send } },
          'Send request',
        ),
        copyButton('Copy as cURL', curl),
        copyButton('Copy as JavaScript', javascript),
        el('button', { on: { click: () => (delete edits[place()], draw()) } }, 'Use example data'),
      ),
    );
    return part;
  }

  /** Says at once when the JSON can't be read, instead of after sending. */
  function checkBody() {
    if (current().isText) return;
    let problem = '';
    try {
      JSON.parse(current().body);
    } catch (error) {
      problem = `This isn't valid JSON yet: ${error.message}`;
    }
    $('bodyError').textContent = problem;
    $('send').disabled = !!problem;
  }

  function statusBadge(status) {
    return el(
      'span',
      { className: `status${status >= 400 || !status ? ' bad' : ''}` },
      status ? String(status) : 'No answer',
    );
  }

  function answerPart() {
    const part = el('section', { ariaLive: 'polite' });
    if (live) {
      if (!answer) {
        part.append(el('h2', {}, 'Example answer'));
      } else {
        part.append(
          el('h2', {}, 'Answer'),
          el(
            'div',
            { className: 'result' },
            statusBadge(answer.status),
            answer.ms === undefined ? null : el('span', { className: 'soft' }, `${answer.ms} ms`),
            answer.file ? null : copyButton('Copy answer', () => pretty(answer.body)),
          ),
        );
        if (answer.status === 401 && loginFor())
          part.append(
            el('p', { className: 'msg err' }, 'The token is no longer valid. Log in again.'),
          );
        if (answer.file)
          part.append(
            el(
              'p',
              { className: 'msg' },
              `A file: ${answer.file.type}, ${answer.file.size} bytes. `,
              answer.file.size
                ? el('a', { href: answer.file.url, target: '_blank' }, 'Open it')
                : null,
            ),
          );
        else part.append(jsonView(answer.body));
        part.append(el('h2', { style: 'margin-top:24px' }, 'Example answer'));
      }
    } else {
      part.append(el('h2', {}, 'Example answer'));
      if (sent)
        part.append(
          el(
            'p',
            { className: 'msg' },
            'This is the recorded answer to the example data; your edits do not change it. On a running backend this button really sends.',
          ),
        );
    }
    const { samples } = opOf(key);
    const sample = samples[shown];
    if (samples.length > 1)
      part.append(
        el(
          'div',
          { id: 'answers', className: 'mode' },
          ...samples.map((s, i) =>
            el(
              'button',
              { ariaPressed: String(i === shown), on: { click: () => ((shown = i), draw()) } },
              `${s.response.status} ${s.response.status < 400 ? 'OK' : 'refused'}`,
            ),
          ),
        ),
      );
    else part.append(el('p', {}, statusBadge(sample.response.status)));
    const body = sample.response.body;
    if (sample.byHand)
      part.append(
        el('p', { className: 'msg' }, 'Written by hand: this list was empty in the sample run.'),
      );
    // A refusal was recorded with other values than the ones in the form: say which.
    if (sample !== sampleOf(key))
      part.append(
        el(
          'p',
          { className: 'msg' },
          `For ${sample.request.path}${sample.request.as ? `, sent by ${sample.request.as}` : ''}${sample.request.body ? `, with ${JSON.stringify(sample.request.body)}` : ''}.`,
        ),
      );
    part.append(
      body?.binary
        ? el('p', {}, `A file: ${body.contentType}, ${body.bytes} bytes.`)
        : jsonView(body),
    );
    return part;
  }

  /** The value of a body field in the samples: "branches[].name" is the name of the first branch. */
  function exampleOf(name) {
    for (const { request } of opOf(key).samples) {
      let value = request.body;
      for (const part of name.split('.')) {
        value = value?.[part.replace('[]', '')];
        if (part.endsWith('[]')) value = value?.[0];
      }
      if (value !== undefined && value !== null) return translate(JSON.stringify(value));
    }
    return '';
  }

  function fieldTable(fields) {
    return el(
      'details',
      {},
      el('summary', {}, `Body fields (${fields.length})`),
      el(
        'div',
        { className: 'scroll' },
        el(
          'table',
          {},
          el(
            'thead',
            {},
            el('tr', {}, ...['Field', 'Example', 'Type', 'Note'].map((t) => el('th', {}, t))),
          ),
          el(
            'tbody',
            {},
            ...fields.map((f) =>
              el(
                'tr',
                {},
                el('td', {}, el('code', {}, f.name), f.required ? ' (required)' : ''),
                el('td', { className: 'ex' }, exampleOf(f.name)),
                el('td', {}, f.type),
                el('td', {}, f.note),
              ),
            ),
          ),
        ),
      ),
    );
  }

  function nextPart() {
    const i = flow.steps.indexOf(key);
    const at = data.flows.indexOf(flow);
    const before = flow.steps[i - 1];
    const after = i >= 0 ? flow.steps[i + 1] : undefined;
    const nextFlow = i >= 0 && !after ? data.flows[at + 1] : undefined;
    if (!before && !after && !nextFlow) return null;
    return el(
      'div',
      { className: 'next' },
      before
        ? el(
            'button',
            { on: { click: () => openStep(before, flow, true) } },
            `Back: ${opOf(before).summary}`,
          )
        : el('span'),
      after
        ? el(
            'button',
            { on: { click: () => openStep(after, flow, true) } },
            `Next: ${opOf(after).summary}`,
          )
        : nextFlow
          ? el(
              'button',
              { on: { click: () => openStep(nextFlow.steps[0], nextFlow, true) } },
              `Next flow: ${nextFlow.title}`,
            )
          : null,
    );
  }

  // --- Organization setup: the popup --------------------------------------------------------------------
  const CREATE = 'POST /api/v1/super-admin/organizations';
  const SWITCH_MODULE = 'PUT /api/v1/super-admin/organizations/{id}/modules/{moduleKey}';
  // In this order, because a module may need the ones before it.
  const MODULES = ['academic', 'students', 'attendance', 'evaluation', 'portal'];
  const RELATED = {
    'GET /api/v1/super-admin/organizations': 'List organizations',
    'PATCH /api/v1/super-admin/organizations/{id}': 'Edit',
    'POST /api/v1/super-admin/organizations/{id}/branches': 'Add a branch',
    [SWITCH_MODULE]: 'Switch a module on or off',
    'POST /api/v1/super-admin/organizations/{id}/admins/{userId}/reset-password':
      'Reset admin password',
    'POST /api/v1/super-admin/organizations/{id}/suspend': 'Suspend',
    'POST /api/v1/super-admin/organizations/{id}/activate': 'Activate',
  };
  const setupFields = () => $('setupForm').elements;

  function addBranch({ name = '', code = '' } = {}) {
    const isFirst = !$('branches').children.length;
    const row = el(
      'div',
      { className: 'branch' },
      el(
        'label',
        { className: 'field' },
        'Branch name',
        el('input', {
          name: 'branchName',
          required: true,
          value: name,
          placeholder: 'KPHB Campus',
        }),
      ),
      el(
        'label',
        { className: 'field' },
        'Code',
        el('input', { name: 'branchCode', required: true, value: code, placeholder: 'KPHB' }),
      ),
      el(
        'button',
        {
          type: 'button',
          ariaLabel: 'Remove this branch',
          disabled: isFirst, // an organization has at least one
          on: { click: () => row.remove() },
        },
        '✕',
      ),
    );
    $('branches').append(row);
    return row;
  }

  function clearSetup() {
    $('setupForm').reset();
    $('branches').replaceChildren();
    addBranch();
    $('setupResult').replaceChildren();
  }

  /** The organization of the sample run. */
  function fillSetup() {
    clearSetup();
    const { admin, branches, ...organization } = sampleOf(CREATE).request.body;
    const fields = setupFields();
    for (const [name, value] of Object.entries(organization)) fields[name].value = value;
    fields.adminName.value = admin.name;
    fields.adminEmail.value = admin.email;
    fields.adminPassword.value = admin.password;
    $('branches').replaceChildren();
    branches.forEach(addBranch);
  }

  /** The request body of the form; empty optional fields are left out. */
  function setupBody() {
    const fields = setupFields();
    const body = {};
    for (const name of [
      'name',
      'slug',
      'code',
      'type',
      'contactName',
      'contactEmail',
      'contactPhone',
    ])
      if (fields[name].value.trim()) body[name] = fields[name].value.trim();
    body.admin = {
      name: fields.adminName.value.trim(),
      email: fields.adminEmail.value.trim(),
      password: fields.adminPassword.value,
    };
    body.branches = [...$('branches').children].map((row) => {
      const [name, code] = row.querySelectorAll('input');
      return { name: name.value.trim(), code: code.value.trim() };
    });
    return body;
  }

  const superAdmin = () => [...logins.values()].reverse().find((p) => p.kind === 'super_admin');

  /** Says who creates the organization, or that a super admin must log in first. */
  function drawSetupNeed() {
    const admin = superAdmin();
    $('setupNeed').hidden = !live || (!!admin && !admin.mustChange);
    $('setupNeed').replaceChildren(
      el(
        'span',
        { style: 'flex:1 1 200px' },
        admin
          ? 'Change the super admin’s temporary password first.'
          : 'Only a super admin can add an organization. Log in first; what you typed here stays.',
      ),
      el(
        'button',
        {
          type: 'button',
          on: {
            click: () => {
              $('setup').close();
              way = 'admin';
              openLogin();
            },
          },
        },
        admin ? 'Change password' : 'Log in as super admin',
      ),
    );
    $('setupCreate').disabled = !$('setupNeed').hidden;
  }

  async function createOrganization() {
    if (!$('setupForm').reportValidity()) return;
    const show = (...parts) => $('setupResult').replaceChildren(...parts);
    const body = setupBody();
    const modules = [...$('modules').querySelectorAll('input:checked')].map((box) => box.value);
    if (!live) {
      done.add(CREATE);
      markMenu();
      return show(
        el('p', { className: 'msg' }, 'Nothing was sent. The API would get this request:'),
        el(
          'div',
          { className: 'line POST' },
          el('span', { className: 'verb' }, 'POST'),
          el('span', { className: 'path' }, pathOf(CREATE)),
        ),
        jsonView(body),
      );
    }
    $('setupCreate').disabled = true;
    const { token } = superAdmin();
    const res = await call('POST', pathOf(CREATE), body, token);
    if (!res.ok) {
      show(...[res.body.message].flat().map((text) => el('p', { className: 'msg err' }, text)));
      $('setupCreate').disabled = false;
      return;
    }
    learnFrom(CREATE, res.body);
    const refused = [];
    for (const moduleKey of modules) {
      const path = `${pathOf(CREATE)}/${res.body.id}/modules/${moduleKey}`;
      const switched = await call('PUT', path, { enabled: true }, token);
      if (!switched.ok) refused.push(`${moduleKey}: ${[switched.body.message].flat().join('. ')}`);
    }
    if (modules.length && !refused.length) done.add(SWITCH_MODULE);
    forgetUntouched();
    draw();
    const { name, admin } = res.body;
    show(
      el('p', { className: 'msg ok' }, `${name} is created. Its admin is ${admin.email}.`),
      ...refused.map((text) => el('p', { className: 'msg err' }, `Not switched on, ${text}`)),
      el(
        'button',
        {
          type: 'button',
          on: {
            click: () => {
              $('setup').close();
              way = 'user';
              Object.assign(typed, { email: admin.email, password: body.admin.password });
              openLogin();
            },
          },
        },
        'Log in as this admin',
      ),
    );
    $('setupCreate').disabled = false;
    $('setupResult').scrollIntoView({ block: 'center' });
  }

  function prepareSetup() {
    $('modules').append(
      ...MODULES.map((name) =>
        el(
          'label',
          {},
          el('input', { type: 'checkbox', value: name, defaultChecked: true }),
          name[0].toUpperCase() + name.slice(1),
        ),
      ),
    );
    $('related').append(
      ...Object.entries(RELATED).map(([k, label]) =>
        el(
          'button',
          {
            on: {
              click: () => {
                $('setup').close();
                openStep(
                  k,
                  data.flows.find((f) => f.id === 'platform'),
                  true,
                );
              },
            },
          },
          label,
        ),
      ),
    );
    clearSetup();
    // The short name follows the name until it is typed by hand; codes are always capitals.
    const fields = setupFields();
    let ownSlug = false;
    fields.slug.addEventListener('input', () => (ownSlug = !!fields.slug.value));
    fields.name.addEventListener('input', () => {
      if (!ownSlug)
        fields.slug.value = fields.name.value
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 40);
    });
    $('setupForm').addEventListener('input', (e) => {
      if (e.target.name === 'code' || e.target.name === 'branchCode')
        e.target.value = e.target.value.toUpperCase();
    });
    $('addBranch').addEventListener('click', () => addBranch().querySelector('input').focus());
    $('setupExample').addEventListener('click', fillSetup);
    $('setupClear').addEventListener('click', () => ((ownSlug = false), clearSetup()));
    $('setupCreate').addEventListener('click', createOrganization);
    $('setupClose').addEventListener('click', () => $('setup').close());
    // A click on the dark area around the popup closes it.
    $('setup').addEventListener('click', (e) => e.target === $('setup') && $('setup').close());
    $('setupOpen').addEventListener('click', () => {
      showMenu(false);
      if (!live && !setupFields().name.value) fillSetup();
      drawSetupNeed();
      $('setup').showModal();
    });
  }

  // --- Moving around --------------------------------------------------------------------------------
  const TOKEN_HASH = 'log-in'; // the address of the login page, next to #exams and the other flows
  let lastKey; // the endpoint to go back to after logging in

  function setHash(id) {
    if (location.hash.slice(1) !== id) history.replaceState(null, '', `#${id}`);
  }

  /** On a phone the menu is a drawer. */
  function showMenu(isOpen) {
    const wasOpen = document.body.classList.contains('menu-open');
    document.body.classList.toggle('menu-open', isOpen);
    $('open').ariaExpanded = String(isOpen);
    if (isOpen) $('pass').focus();
    else if (wasOpen) $('open').focus();
  }

  /** After a click in the menu or on Next: to the top of the new page. */
  function toTop() {
    showMenu(false);
    scrollTo(0, 0);
    $('title').focus({ preventScroll: true });
  }

  function openLogin() {
    if (key !== LOGIN) lastKey = key;
    key = LOGIN;
    flow ??= data.flows[0];
    loginNote = null;
    setHash(TOKEN_HASH);
    draw();
    toTop();
  }

  /** Untouched values are filled in again: earlier steps may have brought new ids. */
  function forgetUntouched() {
    for (const at of Object.keys(edits)) if (!edits[at].typed) delete edits[at];
  }

  function openStep(k, f, byHand) {
    key = k;
    flow = f;
    setHash(flow.id);
    answer = null;
    sent = false;
    if (live) forgetUntouched();
    shown = Math.max(0, opOf(k).samples.indexOf(sampleOf(k)));
    flow.group.open = true;
    if (flow.also.includes(k)) flow.more.open = true;
    draw();
    const { button } = menuItems.find((item) => item.k === k && item.f === f);
    button.scrollIntoView({ block: 'nearest' });
    if (byHand) toTop();
  }

  function setMode(isLive) {
    if (live !== isLive) logins.clear(); // a sample token is no use on a server, and the other way round
    if (!logins.has(active)) active = '';
    live = isLive;
    for (const at of Object.keys(edits)) if (live || !edits[at].typed) delete edits[at]; // live steps may start with other values
    $('liveMode').ariaPressed = String(live);
    $('sampleMode').ariaPressed = String(!live);
    $('modeNote').textContent = live
      ? `Requests change the data of ${API ? 'localhost:3000' : location.host}.`
      : $('liveMode').disabled
        ? 'Recorded answers of a real run. To send requests, open localhost:3000/api/playground on a running backend.'
        : 'Recorded answers. Nothing is sent.';
    answer = null;
    loginNote = null;
    draw();
  }

  async function start(saved) {
    try {
      data = self.playgroundData; // the one-file version brings its data along
      if (!data) {
        const res = await fetch('playground-data.json');
        if (!res.ok) throw new Error(`answer ${res.status}`);
        data = await res.json();
      }
    } catch (error) {
      $('modeNote').textContent =
        `The endpoints could not be loaded (${error.message}). Reload the page.`;
      return;
    }
    Object.assign(edits, saved?.edits);
    buildMenu();
    $('search').addEventListener('input', drawTree);
    $('pass').addEventListener('click', openLogin);
    prepareSetup();
    $('open').addEventListener('click', () => showMenu(true));
    $('shade').addEventListener('click', () => showMenu(false));
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape') showMenu(false);
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('send')?.click();
    });
    $('sampleMode').addEventListener('click', () => setMode(false));
    $('liveMode').addEventListener('click', () => setMode(true));
    const openHash = () => {
      const id = location.hash.slice(1);
      const f = data.flows.find((x) => x.id === id);
      if (id === TOKEN_HASH) openLogin();
      else if (f && (f !== flow || key === LOGIN)) openStep(f.steps[0], f);
      return !!f || id === TOKEN_HASH;
    };
    addEventListener('hashchange', openHash);
    const savedFlow = data.flows.find((f) => f.id === saved?.flowId);
    if (saved?.key === LOGIN) openLogin();
    else if (savedFlow && data.operations[saved.key]) openStep(saved.key, savedFlow);
    else if (!openHash()) openStep(data.flows[0].steps[0], data.flows[0]);

    setMode(false);
    // Live mode only where a gateway serves this page.
    const health = await fetch(`${API}/api/v1/health`)
      .then(
        (r) => r.json(),
        () => null,
      )
      .catch(() => null);
    if (health?.services) {
      $('liveMode').disabled = false;
      setMode(true);
    } else
      $('liveMode').title =
        'Open http://localhost:3000/api/playground on a running backend to send requests';
  }

  // On claude.ai a new version reloads the page: keep the step and the edits, without passwords.
  const hot = self.claude?.hot;
  hot?.snapshot?.(() => ({
    key,
    flowId: flow?.id,
    edits: Object.fromEntries(
      Object.entries(edits).filter(([, e]) => !/password|"code"/i.test(e.body ?? '')),
    ),
  }));
  if (hot?.ready) hot.ready(start);
  else start(hot?.data);
}
