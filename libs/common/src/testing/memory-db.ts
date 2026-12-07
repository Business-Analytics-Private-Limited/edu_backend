/**
 * AN IN-MEMORY DATABASE for unit tests of code that reads what it wrote (trees of classes,
 * placements, marks): rows live in plain arrays, and the usual Prisma calls work on them.
 *
 *   const db = memoryDb({ class: [{ id: 'c1', level: 1, code: 'C8' }] }, schemaOf('academic'));
 *   const prisma = fakePrisma(db);              // as with fakeDb()
 *   await service.addSection(...);
 *   expect(db.rows.class).toHaveLength(2);
 *
 * Every method is still a jest.fn(), so a test can check calls or replace one answer
 * (db.class.count.mockResolvedValueOnce(3)).
 *
 * With the service's schema (schemaOf), rows get the columns' defaults (null, false, ACTIVE …)
 * and relations work: `where: { enrolments: { some: … } }`, `include: { guardian: true }`,
 * `select: { _count: { select: { children: true } } }`.
 *
 * Kept small on purpose: `where` understands values, null, in / notIn / not / lt / lte / gt /
 * gte / contains / startsWith / has / hasSome, AND / OR / NOT, and some / none / every / is.
 * New rows get an id and createdAt / updatedAt.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;
type AnyFn = jest.Mock<any, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Args = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A relation of a table: rows of `table` whose `to` column equals this row's `from` column. */
export interface Relation {
  table: string;
  from: string;
  to: string;
  many: boolean;
}

/** What the schema says: each table's column defaults and relations. */
export interface Schema {
  defaults: Record<string, Row>;
  relations: Record<string, Record<string, Relation>>;
}

const tableName = (model: string) => model[0].toLowerCase() + model.slice(1);

/**
 * Reads a service's prisma/schema.prisma: optional columns default to null, lists to [], and
 * @default(false / true / 0 / ENUM / "text") is used; relations come from the relation fields.
 */
export function schemaOf(service: string): Schema {
  const text = readFileSync(
    join(process.cwd(), 'apps', service, 'prisma', 'schema.prisma'),
    'utf8',
  );
  const models = [...text.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].map(([, name, body]) => ({
    name,
    fields: body
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^\w+\s+\w/.test(l) && !l.startsWith('//'))
      .map((line) => {
        const [field, type] = line.split(/\s+/);
        return {
          field,
          type,
          base: type.replace(/[?[\]]/g, ''),
          line,
          relationName: line.match(/@relation\("([^"]+)"/)?.[1],
          column: line.match(/fields: \[(\w+)\]/)?.[1],
        };
      }),
  }));
  const models_ = new Set(models.map((m) => m.name));
  const schema: Schema = { defaults: {}, relations: {} };
  for (const { name, fields } of models) {
    const defaults: Row = {};
    const relations: Record<string, Relation> = {};
    for (const f of fields) {
      if (models_.has(f.base)) {
        if (f.column) {
          // This side holds the column: Enrolment.student (fields: [studentId]).
          relations[f.field] = { table: tableName(f.base), from: f.column, to: 'id', many: false };
        } else {
          // The other side: Student.enrolments, Class.children.
          const back = models
            .find((m) => m.name === f.base)!
            .fields.find((o) => o.base === name && o.column && o.relationName === f.relationName);
          if (back) {
            relations[f.field] = {
              table: tableName(f.base),
              from: 'id',
              to: back.column!,
              many: f.type.endsWith('[]'),
            };
          }
        }
        continue;
      }
      const value = f.line.match(/@default\(([^()]*)\)/)?.[1];
      if (value === 'true' || value === 'false') defaults[f.field] = value === 'true';
      else if (value !== undefined && /^-?\d+(\.\d+)?$/.test(value))
        defaults[f.field] = Number(value);
      else if (value !== undefined && /^[A-Z][A-Z_0-9]*$/.test(value)) defaults[f.field] = value;
      else if (value !== undefined && /^".*"$/.test(value)) defaults[f.field] = value.slice(1, -1);
      else if (f.type.endsWith('[]')) defaults[f.field] = [];
      else if (f.type.endsWith('?')) defaults[f.field] = null;
    }
    schema.defaults[tableName(name)] = defaults;
    schema.relations[tableName(name)] = relations;
  }
  return schema;
}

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
]);

const plain = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !(v instanceof Date) && !Array.isArray(v);
/** Dates compare by time, and Prisma decimals by number. */
const value = (v: unknown) =>
  v instanceof Date ? v.getTime() : plain(v) && typeof v.toNumber === 'function' ? Number(v) : v;
const same = (a: unknown, b: unknown) => value(a) === value(b) || (a == null && b == null);
const text = (v: unknown, insensitive: boolean) =>
  insensitive ? String(v ?? '').toLowerCase() : String(v ?? '');

/** Does one column's value match a filter ({ in: [...] }, { gte: 3 }, 'MPC', null …)? */
function columnMatches(actual: unknown, filter: unknown): boolean {
  if (!plain(filter)) return same(actual, filter);
  const f = filter;
  const i = f.mode === 'insensitive';
  const v = value(actual) as number;
  const n = (x: unknown) => value(x) as number;
  const list = (actual as unknown[]) ?? [];
  return (
    (!('equals' in f) || (i ? text(actual, i) === text(f.equals, i) : same(actual, f.equals))) &&
    (!('in' in f) ||
      (f.in as unknown[]).some((x) => (i ? text(actual, i) === text(x, i) : same(actual, x)))) &&
    (!('notIn' in f) || !(f.notIn as unknown[]).some((x) => same(actual, x))) &&
    (!('not' in f) || !columnMatches(actual, f.not)) &&
    (!('lt' in f) || (actual != null && v < n(f.lt))) &&
    (!('lte' in f) || (actual != null && v <= n(f.lte))) &&
    (!('gt' in f) || (actual != null && v > n(f.gt))) &&
    (!('gte' in f) || (actual != null && v >= n(f.gte))) &&
    (!('contains' in f) || text(actual, i).includes(text(f.contains, i))) &&
    (!('startsWith' in f) || text(actual, i).startsWith(text(f.startsWith, i))) &&
    (!('endsWith' in f) || text(actual, i).endsWith(text(f.endsWith, i))) &&
    (!('has' in f) || list.some((x) => same(x, f.has))) &&
    (!('hasSome' in f) || (f.hasSome as unknown[]).some((x) => list.includes(x)))
  );
}

function sorted(rows: Row[], orderBy: unknown): Row[] {
  const orders = ([] as Row[]).concat((orderBy ?? []) as Row);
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

/** Applies `data` to a row: values, { set }, { increment }, { decrement }; nested writes are left out. */
function applied(row: Row, data: Row, relations: Record<string, Relation>): Row {
  const next = { ...row };
  for (const [key, change] of Object.entries(data)) {
    if (change === undefined || key in relations) continue;
    if (plain(change) && 'set' in change) next[key] = change.set;
    else if (plain(change) && 'increment' in change) {
      next[key] = Number(next[key] ?? 0) + Number(change.increment);
    } else if (plain(change) && 'decrement' in change) {
      next[key] = Number(next[key] ?? 0) - Number(change.decrement);
    } else next[key] = change; // a value, or a JSON column
  }
  return next;
}

let counter = 0;
const newId = () => `00000000-0000-7000-8000-${String(++counter).padStart(12, '0')}`;

export type MemoryDb = Record<string, Record<string, AnyFn>> & {
  /** The rows of every table, to check what the code wrote. */
  rows: Record<string, Row[]>;
  $queryRaw: AnyFn;
  $executeRaw: AnyFn;
  $queryRawUnsafe: AnyFn;
  $executeRawUnsafe: AnyFn;
};

/**
 * A database holding `seed` (table name → rows); tables not seeded start empty. `schema` gives
 * the columns' defaults and the relations (schemaOf('students')); `defaults` adds or overrides
 * defaults per table ({ class: { isActive: true } }).
 */
export function memoryDb(
  seed: Record<string, Row[]> = {},
  schema: Partial<Schema> = {},
  defaults: Record<string, Row> = {},
): MemoryDb {
  const rows: Record<string, Row[]> = {};
  // Read the list on every call, so a test may replace db.rows.<table> with a new array.
  const all = (table: string) => (rows[table] ??= []);
  const defaultsOf = (table: string) => ({ ...schema.defaults?.[table], ...defaults[table] });
  const relationsOf = (table: string) => schema.relations?.[table] ?? {};
  for (const [table, list] of Object.entries(seed)) {
    rows[table] = list.map((r) => ({ ...defaultsOf(table), ...r }));
  }

  /** The rows a relation of `row` reaches: a list, or one row (or null). */
  const related = (row: Row, relation: Relation) => {
    const found = all(relation.table).filter((r) => same(r[relation.to], row[relation.from]));
    return relation.many ? found : (found[0] ?? null);
  };

  const matches = (table: string, row: Row, where: Where = {}): boolean =>
    Object.entries(where).every(([key, filter]) => {
      if (filter === undefined) return true;
      const many = ([] as Where[]).concat(filter as Where);
      if (key === 'AND') return many.every((w) => matches(table, row, w));
      if (key === 'OR') return (filter as Where[]).some((w) => matches(table, row, w));
      if (key === 'NOT') return !many.some((w) => matches(table, row, w));
      const relation = relationsOf(table)[key];
      if (relation && plain(filter)) {
        const other = related(row, relation);
        const sub = (w: unknown, r: Row) => matches(relation.table, r, w as Where);
        if (relation.many) {
          const list = other as Row[];
          if ('some' in filter) return list.some((r) => sub(filter.some, r));
          if ('none' in filter) return !list.some((r) => sub(filter.none, r));
          if ('every' in filter) return list.every((r) => sub(filter.every, r));
          return true;
        }
        const one = other as Row | null;
        if ('is' in filter) return filter.is === null ? one === null : !!one && sub(filter.is, one);
        if ('isNot' in filter) {
          return filter.isNot === null ? one !== null : !one || !sub(filter.isNot, one);
        }
        return !!one && sub(filter, one);
      }
      // A compound unique key ({ branchId_groupCode: { branchId, groupCode } }).
      if (plain(filter) && !(key in row) && !Object.keys(filter).some((k) => OPERATORS.has(k))) {
        return matches(table, row, filter);
      }
      return columnMatches(row[key], filter);
    });

  /** The row with the relations and counts that `include` or `select` ask for. */
  const shaped = (table: string, row: Row, args: Args = {}): Row => {
    const wanted = (args.include ?? args.select) as Row | undefined;
    // `select` gives only the fields asked for; `include` the whole row and the relations.
    const out: Row = args.select ? {} : { ...row };
    for (const [key, ask] of Object.entries(wanted ?? {})) {
      if (!ask) continue;
      if (!(key in relationsOf(table)) && key !== '_count') {
        out[key] = row[key];
        continue;
      }
      if (key === '_count') {
        const counts: Row = {};
        const which = plain(ask) && plain(ask.select) ? ask.select : relationsOf(table);
        for (const [name, how] of Object.entries(which)) {
          const relation = relationsOf(table)[name];
          if (!relation?.many || !how) continue;
          const where = plain(how) ? (how.where as Where) : undefined;
          const list = related(row, relation) as Row[];
          counts[name] = list.filter((r) => matches(relation.table, r, where)).length;
        }
        out._count = counts;
        continue;
      }
      const relation = relationsOf(table)[key];
      if (!relation) continue;
      const nested = plain(ask) ? (ask as Args) : {};
      const other = related(row, relation);
      out[key] = relation.many
        ? query(relation.table, other as Row[], nested)
        : other && shaped(relation.table, other as Row, nested);
    }
    return out;
  };

  /** Adds a row with its defaults, and the rows of nested creates ({ enrolments: { create } }). */
  const insert = (table: string, data: Row): Row => {
    const now = new Date();
    const start = { id: newId(), createdAt: now, updatedAt: now, ...defaultsOf(table) };
    const row = applied(start, data, relationsOf(table));
    all(table).push(row);
    for (const [key, change] of Object.entries(data)) {
      const relation = relationsOf(table)[key];
      if (!relation?.many || !plain(change) || !change.create) continue;
      for (const child of ([] as Row[]).concat(change.create as Row)) {
        insert(relation.table, { ...child, [relation.to]: row[relation.from] });
      }
    }
    return row;
  };

  /** where, orderBy, distinct, skip and take, then the shape of each row. */
  const query = (table: string, list: Row[], args: Args = {}) => {
    let found = sorted(
      list.filter((r) => matches(table, r, args.where)),
      args.orderBy,
    );
    if (args.distinct) {
      const seen = new Set<string>();
      found = found.filter((r) => {
        const key = JSON.stringify((args.distinct as string[]).map((k) => r[k]));
        return seen.has(key) ? false : (seen.add(key), true);
      });
    }
    const skip = args.skip ?? 0;
    found = found.slice(skip, args.take !== undefined ? skip + args.take : undefined);
    return found.map((r) => shaped(table, r, args));
  };

  const table = (name: string) => {
    const where = (args: Args = {}) => all(name).filter((r) => matches(name, r, args.where));
    const create = (data: Row) => insert(name, data);
    const one = (args: Args) => {
      const row = where(args)[0];
      if (!row) throw new Error(`No ${name} record found for ${JSON.stringify(args.where)}.`);
      return row;
    };
    const replace = (row: Row, data: Row) => {
      const next = applied(row, { ...data, updatedAt: new Date() }, relationsOf(name));
      all(name)[all(name).indexOf(row)] = next;
      return next;
    };
    const pick = (found: Row[], fields: Row, f: (n: number[]) => number) =>
      Object.fromEntries(
        Object.keys(fields).map((k) => {
          const numbers = found
            .map((r) => r[k])
            .filter((v) => v != null)
            .map(Number);
          return [k, numbers.length ? f(numbers) : null];
        }),
      );
    const without = (fields: Row, key: string) =>
      Object.fromEntries(Object.entries(fields).filter(([k]) => k !== key));
    const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
    const aggregate = (found: Row[], args: Args) => ({
      ...(args._count && {
        _count:
          args._count === true
            ? found.length
            : { _all: found.length, ...pick(found, without(args._count, '_all'), (n) => n.length) },
      }),
      ...(args._max && { _max: pick(found, args._max, (n) => Math.max(...n)) }),
      ...(args._min && { _min: pick(found, args._min, (n) => Math.min(...n)) }),
      ...(args._sum && { _sum: pick(found, args._sum, sum) }),
      ...(args._avg && { _avg: pick(found, args._avg, (n) => sum(n) / n.length) }),
    });

    const methods: Record<string, (args: Args) => unknown> = {
      findMany: (args) => query(name, all(name), args),
      findFirst: (args) => query(name, all(name), args)[0] ?? null,
      findUnique: (args) => query(name, all(name), args)[0] ?? null,
      findFirstOrThrow: (args) => shaped(name, one(args), args),
      findUniqueOrThrow: (args) => shaped(name, one(args), args),
      count: (args) => where(args).length,
      create: (args) => shaped(name, create(args.data), args),
      createMany: (args) => {
        const list = ([] as Row[]).concat(args.data);
        list.forEach(create);
        return { count: list.length };
      },
      createManyAndReturn: (args) => ([] as Row[]).concat(args.data).map(create),
      update: (args) => shaped(name, replace(one(args), args.data), args),
      updateMany: (args) => {
        const found = where(args);
        found.forEach((r) => replace(r, args.data));
        return { count: found.length };
      },
      upsert: (args) => {
        const row = where(args)[0];
        return shaped(name, row ? replace(row, args.update) : create(args.create), args);
      },
      delete: (args) => {
        const row = one(args);
        all(name).splice(all(name).indexOf(row), 1);
        return row;
      },
      deleteMany: (args) => {
        const gone = where(args);
        gone.forEach((r) => all(name).splice(all(name).indexOf(r), 1));
        return { count: gone.length };
      },
      aggregate: (args) => aggregate(where(args), args),
      groupBy: (args) => {
        const groups = new Map<string, Row[]>();
        for (const r of where(args)) {
          const key = JSON.stringify((args.by as string[]).map((k) => r[k]));
          groups.set(key, [...(groups.get(key) ?? []), r]);
        }
        return [...groups.values()].map((group) => ({
          ...Object.fromEntries((args.by as string[]).map((k) => [k, group[0][k]])),
          ...aggregate(group, args),
        }));
      },
    };
    const fns: Record<string, AnyFn> = {};
    for (const [method, work] of Object.entries(methods)) {
      fns[method] = jest.fn(async (args: Args = {}) => work(args));
    }
    return fns;
  };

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
      if (!(name in target)) target[name] = table(name);
      return target[name];
    },
  }) as MemoryDb;
}
