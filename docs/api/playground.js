/**
 * The API playground (playground.html): flows on the left, their steps, and a desk to edit and
 * send one request. Its data is playground-data.json, made by scripts/api-collection.mjs.
 *
 * Two modes:
 *   Recorded answers  shows what the API answered in the sample run; nothing is sent.
 *   Live server       sends the request to the gateway that serves this page (/api/playground).
 * In live mode the ids of the sample run are replaced by the ids your server answered, so the
 * steps of a flow can be sent one after another without copying ids. Tokens stay in memory.
 */
{
  const $ = (id) => document.getElementById(id);
  let data;
  let flow;
  let key;
  let live = false;
  let answer = null; // the live answer on screen
  let shown = 0; // which recorded answer is on screen
  let sent = false;
  const edits = {}; // what was typed, per flow and endpoint
  const done = new Set();
  const tokens = new Map(); // email -> { token, kind }
  let lastPassword = ''; // of the last login, for "Change your password"
  let sendAs = '';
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
      if (k.endsWith('/auth/change-password') && lastPassword)
        body = { currentPassword: lastPassword, newPassword: `${lastPassword}-New1` };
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
  /** The login used for this step: the one chosen, else the same person as in the sample. */
  function tokenFor() {
    if (isPublic()) return undefined;
    if (sendAs) return tokens.get(sendAs)?.token;
    const same = tokens.get(sampleOf(key)?.request.as);
    if (same && !key.includes('/auth/')) return same.token;
    // Otherwise the last person who logged in and is of the right kind.
    const { access } = opOf(key);
    const people = [...tokens.values()].reverse();
    const kind = access.includes('super admin')
      ? 'super_admin'
      : access.startsWith('Parent')
        ? 'portal'
        : access.startsWith('Any logged-in')
          ? null
          : 'staff';
    return people.find((p) => !kind || p.kind === kind)?.token;
  }

  // --- Sending -----------------------------------------------------------------------------------
  async function send() {
    sent = true;
    const state = current();
    if (!live) {
      done.add(key);
      return draw();
    }
    const init = { method: verbOf(key), headers: {} };
    const token = tokenFor();
    if (token) init.headers.Authorization = `Bearer ${token}`;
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
    try {
      const res = await fetch(urlOf(state), init);
      const type = res.headers.get('content-type') ?? '';
      answer = { status: res.status };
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
        done.add(asked);
        for (const id of JSON.stringify(answer.body ?? '').match(UUID) ?? []) liveIds.add(id);
        const made =
          answer.body?.guardianId ?? answer.body?.id ?? answer.body?.run?.id ?? answer.body?.runId;
        if (verbOf(asked) === 'POST' && made) last[kindOf(pathOf(asked))] = made;
        rememberRecords(answer.body);
        learnIds(sampleOf(asked)?.response.body, answer.body);
        if (answer.body?.accessToken) {
          // Logged in: later steps are sent as this person.
          const { user } = answer.body;
          tokens.delete(user.email); // so the last login comes last
          tokens.set(user.email, {
            token: answer.body.accessToken,
            kind:
              user.type === 'super_admin' ? user.type : user.kind === 'staff' ? 'staff' : 'portal',
          });
          lastPassword = JSON.parse(state.body).password;
          for (const at of Object.keys(edits))
            if (at.endsWith('/auth/change-password')) delete edits[at];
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
    const base = live ? location.origin : 'http://localhost:3000';
    const parts = [`curl -X ${verbOf(key)} ${quote(base + urlOf(state))}`];
    if (!isPublic() && !needsDeviceKey() && pathOf(key).startsWith('/api/'))
      parts.push(`-H 'Authorization: Bearer <token>'`);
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

  // --- Drawing ------------------------------------------------------------------------------------
  function draw() {
    drawFlows();
    drawSteps();
    drawDesk();
  }

  function drawFlows() {
    $('flows').replaceChildren(
      ...data.flows.map((f, i) =>
        el(
          'button',
          { ariaCurrent: String(f === flow), on: { click: () => openFlow(f) } },
          el('span', {}, `${i + 1}`),
          el('span', {}, f.title),
        ),
      ),
    );
    $('flowSelect').value = flow.id;
  }

  function stepButton(k) {
    return el(
      'button',
      { className: 'step', ariaCurrent: String(k === key), on: { click: () => openStep(k, true) } },
      opOf(k).summary,
      el('small', {}, short(k)),
    );
  }

  function drawSteps() {
    const words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length) {
      const hits = Object.keys(data.operations).filter((k) =>
        words.every((w) => `${k} ${opOf(k).summary}`.toLowerCase().includes(w)),
      );
      $('steps').replaceChildren(
        el('h2', {}, hits.length === 1 ? '1 endpoint' : `${hits.length} endpoints`),
        el(
          'p',
          { className: 'soft' },
          hits.length
            ? 'Clear the search to see the flows.'
            : 'Try a shorter word, such as “exam”.',
        ),
        ...hits.map(stepButton),
      );
      return;
    }
    $('steps').replaceChildren(
      el('h2', {}, flow.title),
      el('p', { className: 'soft' }, flow.who),
      el('p', {}, flow.about),
      el(
        'ol',
        { id: 'main' },
        ...flow.steps.map((k, i) =>
          el(
            'li',
            { className: k === key ? 'now' : done.has(k) ? 'done' : '', data: { n: i + 1 } },
            stepButton(k),
          ),
        ),
      ),
      el('h3', {}, 'More: lists, changes, deletes'),
      ...flow.also.map(stepButton),
    );
  }

  function drawDesk() {
    const op = opOf(key);
    $('desk').replaceChildren(
      ...[
        el('h2', {}, op.summary),
        el(
          'div',
          { className: 'line' },
          el('span', { className: `verb ${verbOf(key)}` }, verbOf(key)),
          el('span', { className: 'path' }, pathOf(key)),
        ),
        el(
          'p',
          { className: 'facts soft' },
          `Who may call: ${op.access || 'the device, by its serial number'}. Answered by the ${op.service} service.${op.note ? ` ${op.note}` : ''}`,
        ),
        el('div', { className: 'pair' }, requestPart(), answerPart()),
        op.fields.length ? fieldTable(op.fields) : null,
        nextPart(),
      ].filter(Boolean),
    );
  }

  function requestPart() {
    const op = opOf(key);
    const state = current();
    const part = el('section', {}, el('h3', {}, 'Request'));
    if (live && !isPublic() && !needsDeviceKey() && pathOf(key).startsWith('/api/')) {
      const people = [...tokens.keys()];
      const pick = el(
        'select',
        { id: 'sendAs', on: { change: (e) => ((sendAs = e.target.value), draw()) } },
        el(
          'option',
          { value: '' },
          people.length ? 'Same person as in the sample' : 'Not logged in yet',
        ),
        ...people.map((email) => el('option', { value: email }, email)),
      );
      pick.value = sendAs;
      part.append(el('label', { className: 'field' }, 'Send as', pick));
      if (!people.length)
        part.append(
          el(
            'p',
            { className: 'msg err' },
            'Log in first: flow 1 for the super admin, flow 2 for everyone else.',
          ),
        );
    }
    const as = sampleOf(key)?.request.as;
    if (!live && as) part.append(el('p', { className: 'msg' }, `Sent in the sample run by ${as}.`));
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
                p.in === 'path' ? 'in the path' : p.required ? 'required' : 'optional',
              ),
              el('input', {
                id: `param-${p.name}`,
                value: translate(state.values[p.name] ?? ''),
                autocomplete: 'off',
                on: {
                  input: (e) => ((state.values[p.name] = e.target.value), (state.typed = true)),
                },
              }),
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
    if (!op.params.length && !state.form && state.body === null)
      part.append(el('p', { className: 'msg' }, 'This call needs no values.'));
    const all = urlOf(state) + (state.body ?? '') + JSON.stringify(state.form ?? '');
    if (live && unknownIds(translate(all)).length)
      part.append(
        el(
          'p',
          { className: 'msg err' },
          'Some ids are still from the sample run. Send the steps (or lists) before this one, or type your own ids.',
        ),
      );
    const copy = el(
      'button',
      {
        on: {
          click: async () => {
            try {
              await navigator.clipboard.writeText(curl());
              copy.textContent = 'Copied';
            } catch {
              copy.textContent = 'Could not copy';
            }
            setTimeout(() => (copy.textContent = 'Copy as cURL'), 1500);
          },
        },
      },
      'Copy as cURL',
    );
    part.append(
      el(
        'div',
        { className: 'acts' },
        el(
          'button',
          { id: 'send', className: 'main', on: { click: send } },
          live ? `Send ${verbOf(key)} to this server` : 'Show the answer',
        ),
        copy,
        el('button', { on: { click: () => (delete edits[place()], draw()) } }, 'Reset'),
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
    const part = el('section', { ariaLive: 'polite' }, el('h3', {}, 'Answer'));
    if (live) {
      if (!answer) {
        part.append(
          el(
            'p',
            { className: 'msg' },
            'Nothing sent yet. Below is the recorded answer, to know what to expect.',
          ),
        );
      } else {
        part.append(el('p', {}, statusBadge(answer.status)));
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
        else part.append(el('pre', {}, pretty(answer.body)));
        return part;
      }
    } else if (!sent) {
      part.append(el('p', { className: 'msg' }, 'Press “Show the answer”.'));
      return part;
    } else {
      part.append(
        el(
          'p',
          { className: 'msg' },
          'Recorded in the sample run; it does not change with your edits.',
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
              `${s.response.status} ${s.response.status < 400 ? 'success' : 'refused'}`,
            ),
          ),
        ),
      );
    else part.append(el('p', {}, statusBadge(sample.response.status)));
    const body = sample.response.body;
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
        : el('pre', {}, pretty(body)),
    );
    return part;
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
          el('thead', {}, el('tr', {}, ...['Field', 'Type', 'Note'].map((t) => el('th', {}, t)))),
          el(
            'tbody',
            {},
            ...fields.map((f) =>
              el(
                'tr',
                {},
                el('td', {}, el('code', {}, f.name), f.required ? ' (required)' : ''),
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
            { on: { click: () => openStep(before, true) } },
            `Back: ${opOf(before).summary}`,
          )
        : el('span'),
      after
        ? el(
            'button',
            { on: { click: () => openStep(after, true) } },
            `Next: ${opOf(after).summary}`,
          )
        : nextFlow
          ? el(
              'button',
              { on: { click: () => openFlow(nextFlow) } },
              `Next flow: ${nextFlow.title}`,
            )
          : null,
    );
  }

  // --- Moving around --------------------------------------------------------------------------------
  function openFlow(f) {
    $('search').value = '';
    flow = f;
    if (location.hash.slice(1) !== f.id) history.replaceState(null, '', `#${f.id}`);
    openStep(f.steps[0]);
  }

  function openStep(k, scroll) {
    key = k;
    const holds = (f) => f?.steps.includes(k) || f?.also.includes(k);
    if (!holds(flow)) flow = data.flows.find(holds);
    if (location.hash.slice(1) !== flow.id) history.replaceState(null, '', `#${flow.id}`);
    answer = null;
    sent = false;
    // Untouched values are filled in again: earlier steps may have brought new ids.
    if (live && !edits[place()]?.typed) delete edits[place()];
    shown = Math.max(0, opOf(k).samples.indexOf(sampleOf(k)));
    draw();
    // On a phone the desk is under the steps.
    if (scroll && innerWidth <= 760) $('desk').scrollIntoView();
    else if (scroll && $('desk').getBoundingClientRect().top < 0) $('desk').scrollIntoView();
  }

  function setMode(isLive) {
    live = isLive;
    for (const at of Object.keys(edits)) delete edits[at]; // live steps may start with other values
    $('liveMode').ariaPressed = String(live);
    $('sampleMode').ariaPressed = String(!live);
    $('modeNote').textContent = live
      ? `Requests really go to ${location.origin} and change its data. Use a test server. Ids are filled in from earlier answers.`
      : 'Answers were recorded from a real run on made-up data. Nothing is sent.';
    answer = null;
    draw();
  }

  async function start(saved) {
    try {
      const res = await fetch('playground-data.json');
      if (!res.ok) throw new Error(`answer ${res.status}`);
      data = await res.json();
    } catch (error) {
      $('steps').textContent =
        `The endpoints could not be loaded (${error.message}). Reload the page.`;
      return;
    }
    Object.assign(edits, saved?.edits);
    $('flowSelect').append(
      ...data.flows.map((f, i) => el('option', { value: f.id }, `${i + 1}. ${f.title}`)),
    );
    $('flowSelect').addEventListener('change', (e) =>
      openFlow(data.flows.find((f) => f.id === e.target.value)),
    );
    $('search').addEventListener('input', drawSteps);
    $('sampleMode').addEventListener('click', () => setMode(false));
    $('liveMode').addEventListener('click', () => setMode(true));
    const fromHash = () => data.flows.find((f) => f.id === location.hash.slice(1));
    addEventListener('hashchange', () => fromHash() && fromHash() !== flow && openFlow(fromHash()));
    flow = data.flows.find((f) => f.id === saved?.flowId);
    if (saved?.key && data.operations[saved.key]) openStep(saved.key);
    else openFlow(fromHash() ?? data.flows[0]);

    // Live mode only where a gateway serves this page.
    const health = await fetch('/api/v1/health')
      .then(
        (r) => r.json(),
        () => null,
      )
      .catch(() => null);
    if (health?.services) $('liveMode').disabled = false;
    else
      $('liveMode').title =
        'Open http://localhost:3000/api/playground on a running backend to send requests';
    if (!health?.services)
      $('modeNote').textContent =
        'Answers were recorded from a real run on made-up data. To send requests, start the backend and open localhost:3000/api/playground.';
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
