/**
 * AN IN-MEMORY DATABASE for unit tests of code that reads what it wrote (trees of classes,
 * placements, marks): rows live in plain arrays, and the usual Prisma calls work on them.
 *
 *   const db = memoryDb({ class: [{ id: 'c1', organizationId: ORG, level: 1, code: 'C8' }] });
 *   const prisma = fakePrisma(db);              // as with fakeDb()
 *   await service.addSection(...);
 *   expect(db.rows.class).toHaveLength(2);
 *
 * Every method is still a jest.fn(), so a test can check calls or replace one answer
 * (db.class.count.mockResolvedValueOnce(3)).
 *
 * Kept small on purpose: `where` understands values, null, in / notIn / not / lt / lte / gt /
 * gte / contains / startsWith / has / hasSome, AND / OR / NOT, and some / none / every on lists
 * a row carries itself. `select` and `include` give the whole row (relations are not joined).
 * New rows get an id and createdAt / updatedAt.
 */
type Row = Record<string, unknown>;
type Where = Record<string, unknown>;
type AnyFn = jest.Mock<any, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const OPERATORS = new Set([
  'equals',
  'in',
  'notIn',
  'not',
  'lt',
  'lte',
  'gt',
  'gte',
  'contains',
  'startsWith',
  'endsWith',
  'mode',
  'has',
  'hasSome',
  'some',
  'none',
  'every',
]);

const plain = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !(v instanceof Date) && !Array.isArray(v);
const value = (v: unknown) => (v instanceof Date ? v.getTime() : v);
const same = (a: unknown, b: unknown) => value(a) === value(b) || (a == null && b == null);
const text = (v: unknown, insensitive: boolean) =>
  insensitive ? String(v ?? '').toLowerCase() : String(v ?? '');

/** Does one field's value match a filter ({ in: [...] }, { gte: 3 }, 'MPC', null …)? */
function fieldMatches(actual: unknown, filter: unknown): boolean {
  if (!plain(filter)) return same(actual, filter);
  const keys = Object.keys(filter);
  if (!keys.every((k) => OPERATORS.has(k))) {
    // A relation the row carries itself ({ role: { templateKey: 'x' } }).
    return plain(actual) ? matches(actual, filter) : actual == null ? false : true;
  }
  const i = filter.mode === 'insensitive';
  const f = filter as Record<string, unknown>;
  const v = value(actual) as number;
  return (
    (!('equals' in f) || (i ? text(actual, i) === text(f.equals, i) : same(actual, f.equals))) &&
    (!('in' in f) || (f.in as unknown[]).some((x) => same(actual, x))) &&
    (!('notIn' in f) || !(f.notIn as unknown[]).some((x) => same(actual, x))) &&
    (!('not' in f) || !fieldMatches(actual, f.not)) &&
    (!('lt' in f) || (actual != null && v < (value(f.lt) as number))) &&
    (!('lte' in f) || (actual != null && v <= (value(f.lte) as number))) &&
    (!('gt' in f) || (actual != null && v > (value(f.gt) as number))) &&
    (!('gte' in f) || (actual != null && v >= (value(f.gte) as number))) &&
    (!('contains' in f) || text(actual, i).includes(text(f.contains, i))) &&
    (!('startsWith' in f) || text(actual, i).startsWith(text(f.startsWith, i))) &&
    (!('endsWith' in f) || text(actual, i).endsWith(text(f.endsWith, i))) &&
    (!('has' in f) || ((actual as unknown[]) ?? []).some((x) => same(x, f.has))) &&
    (!('hasSome' in f) ||
      (f.hasSome as unknown[]).some((x) => ((actual as unknown[]) ?? []).includes(x))) &&
    (!('some' in f) || ((actual as Row[]) ?? []).some((r) => matches(r, f.some as Where))) &&
    (!('none' in f) || !((actual as Row[]) ?? []).some((r) => matches(r, f.none as Where))) &&
    (!('every' in f) || ((actual as Row[]) ?? []).every((r) => matches(r, f.every as Where)))
  );
}

/** Does a row match a whole `where`? */
export function matches(row: Row, where: Where = {}): boolean {
  return Object.entries(where).every(([key, filter]) => {
    if (filter === undefined) return true;
    if (key === 'AND') return ([] as Where[]).concat(filter as Where).every((w) => matches(row, w));
    if (key === 'OR') return (filter as Where[]).some((w) => matches(row, w));
    if (key === 'NOT') return !([] as Where[]).concat(filter as Where).some((w) => matches(row, w));
    // A compound unique key ({ organizationId_code: { organizationId, code } }).
    if (key.includes('_') && plain(filter) && !(key in row)) return matches(row, filter);
    return fieldMatches(row[key], filter);
  });
}

function sorted(rows: Row[], orderBy: unknown): Row[] {
  const orders = ([] as Record<string, 'asc' | 'desc'>[]).concat(
    (orderBy ?? []) as Record<string, 'asc' | 'desc'>,
  );
  return [...rows].sort((a, b) => {
    for (const order of orders) {
      for (const [key, direction] of Object.entries(order)) {
        if (typeof direction !== 'string') continue; // ordering by a relation: not kept
        const x = value(a[key]) as number;
        const y = value(b[key]) as number;
        if (x === y) continue;
        const less = x == null ? true : y == null ? false : x < y;
        return (less ? -1 : 1) * (direction === 'desc' ? -1 : 1);
      }
    }
    return 0;
  });
}

/** Applies `data` to a row: plain values, { increment }, { decrement }, { set }; nested writes are left out. */
function applied(row: Row, data: Row): Row {
  const next = { ...row };
  for (const [key, change] of Object.entries(data)) {
    if (change === undefined) continue;
    if (plain(change)) {
      if ('set' in change) next[key] = change.set;
      else if ('increment' in change) next[key] = Number(next[key] ?? 0) + Number(change.increment);
      else if ('decrement' in change) next[key] = Number(next[key] ?? 0) - Number(change.decrement);
      else if (!('create' in change || 'connect' in change || 'deleteMany' in change)) {
        next[key] = change; // a JSON column
      }
    } else next[key] = change;
  }
  return next;
}

let counter = 0;
const newId = () => `00000000-0000-7000-8000-${String(++counter).padStart(12, '0')}`;

type Args = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function memoryTable(store: Record<string, Row[]>, name: string, defaults: Row = {}) {
  // Read the list on every call, so a test may replace db.all().<table> with a new array.
  const all = () => (store[name] ??= []);
  const find = (args: Args = {}) => {
    let found = sorted(
      all().filter((r) => matches(r, args.where)),
      args.orderBy,
    );
    if (args.distinct) {
      const seen = new Set<string>();
      found = found.filter((r) => {
        const key = JSON.stringify((args.distinct as string[]).map((k) => r[k]));
        return seen.has(key) ? false : (seen.add(key), true);
      });
    }
    return found.slice(
      args.skip ?? 0,
      args.take !== undefined ? (args.skip ?? 0) + args.take : undefined,
    );
  };
  const create = (data: Row) => {
    const now = new Date();
    const row = applied({ id: newId(), createdAt: now, updatedAt: now, ...defaults }, data);
    all().push(row);
    return row;
  };
  const updateWhere = (where: Where, data: Row) => {
    let count = 0;
    all().forEach((r, i) => {
      if (matches(r, where)) {
        all()[i] = applied(r, data);
        count++;
      }
    });
    return count;
  };
  const one = (args: Args) => {
    const row = all().find((r) => matches(r, args.where));
    if (!row) throw new Error('Record to update not found.');
    return row;
  };
  const sum = (
    found: Row[],
    fields: Record<string, boolean>,
    pick: (n: number[]) => number | null,
  ) =>
    Object.fromEntries(
      Object.keys(fields).map((k) => {
        const numbers = found.map((r) => r[k]).filter((v) => v != null) as number[];
        return [k, numbers.length ? pick(numbers) : null];
      }),
    );
  const aggregate = (found: Row[], args: Args) => ({
    ...(args._count && { _count: args._count === true ? found.length : { _all: found.length } }),
    ...(args._max && { _max: sum(found, args._max, (n) => Math.max(...n)) }),
    ...(args._min && { _min: sum(found, args._min, (n) => Math.min(...n)) }),
    ...(args._sum && { _sum: sum(found, args._sum, (n) => n.reduce((a, b) => a + b, 0)) }),
  });

  const methods: Record<string, (args: Args) => unknown> = {
    findMany: (args) => find(args),
    findFirst: (args) => find(args)[0] ?? null,
    findUnique: (args) => find(args)[0] ?? null,
    findFirstOrThrow: (args) => one(args),
    findUniqueOrThrow: (args) => one(args),
    count: (args = {}) => find({ where: args.where }).length,
    create: (args) => create(args.data),
    createMany: (args) => {
      const list = ([] as Row[]).concat(args.data);
      list.forEach(create);
      return { count: list.length };
    },
    createManyAndReturn: (args) => ([] as Row[]).concat(args.data).map(create),
    update: (args) => {
      const row = one(args);
      const next = applied(row, args.data);
      all()[all().indexOf(row)] = next;
      return next;
    },
    updateMany: (args) => ({ count: updateWhere(args.where ?? {}, args.data) }),
    upsert: (args) => {
      const row = all().find((r) => matches(r, args.where));
      if (!row) return create({ ...args.create });
      const next = applied(row, args.update);
      all()[all().indexOf(row)] = next;
      return next;
    },
    delete: (args) => {
      const row = one(args);
      all().splice(all().indexOf(row), 1);
      return row;
    },
    deleteMany: (args = {}) => {
      const gone = all().filter((r) => matches(r, args.where));
      gone.forEach((r) => all().splice(all().indexOf(r), 1));
      return { count: gone.length };
    },
    aggregate: (args) => aggregate(find({ where: args.where }), args),
    groupBy: (args) => {
      const groups = new Map<string, Row[]>();
      for (const r of find({ where: args.where })) {
        const key = JSON.stringify((args.by as string[]).map((k) => r[k]));
        groups.set(key, [...(groups.get(key) ?? []), r]);
      }
      return [...groups.values()].map((group) => ({
        ...Object.fromEntries((args.by as string[]).map((k) => [k, group[0][k]])),
        ...aggregate(group, args),
      }));
    },
  };
  const table: Record<string, AnyFn> = {};
  for (const [name, work] of Object.entries(methods)) {
    table[name] = jest.fn(async (args: Args) => work(args));
  }
  return table;
}

export type MemoryDb = Record<string, Record<string, AnyFn>> & {
  /** The rows of every table, to check what the code wrote. */
  rows: Record<string, Row[]>;
  $queryRaw: AnyFn;
  $executeRaw: AnyFn;
};

/**
 * A database holding `seed` (table name → rows); tables not seeded start empty. `defaults` are
 * the columns' database defaults per table, given to seeded and new rows
 * ({ class: { isActive: true, branchId: null } }).
 */
export function memoryDb(
  seed: Record<string, Row[]> = {},
  defaults: Record<string, Row> = {},
): MemoryDb {
  const rows: Record<string, Row[]> = {};
  for (const [name, list] of Object.entries(seed)) {
    rows[name] = list.map((r) => ({ ...defaults[name], ...r }));
  }
  const tables: Record<string, unknown> = {
    rows,
    $queryRaw: jest.fn(async () => []),
    $executeRaw: jest.fn(async () => 0),
    $queryRawUnsafe: jest.fn(async () => []),
    $executeRawUnsafe: jest.fn(async () => 0),
  };
  return new Proxy(tables, {
    get(target, name: string) {
      if (typeof name !== 'string' || name === 'then') return undefined;
      if (!(name in target)) target[name] = memoryTable(rows, name, defaults[name]);
      return target[name];
    },
  }) as MemoryDb;
}
