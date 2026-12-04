/**
 * TEST DOUBLES for unit tests (no database, no other services). Used by the *.spec.ts files of
 * every service:
 *
 *   const db = fakeDb();                         // db.student.findMany etc. are jest.fn()s
 *   db.student.findFirst.mockResolvedValue({ id: 's1', … });
 *   const prisma = fakePrisma(db);               // forOrganization(org, work) runs work(db)
 *   const students = fake<StudentsClient>();     // every method a jest.fn()
 *   const service = new StudentsService(prisma as never, audit as never, students);
 *
 * A table method nobody set answers undefined (findMany: []), so a test only sets what the code
 * under test reads.
 */
import type { CurrentUser } from '../current-user';

type AnyFn = jest.Mock<any, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** One table: every method (findMany, create, …) is a jest.fn(), made when first used. */
export type FakeTable = Record<string, AnyFn>;
/** The database inside forOrganization: any table, plus $queryRaw / $executeRaw. */
export type FakeDb = Record<string, FakeTable> & {
  $queryRaw: AnyFn;
  $executeRaw: AnyFn;
  $queryRawUnsafe: AnyFn;
  $executeRawUnsafe: AnyFn;
};

const LISTS = new Set(['findMany', 'groupBy', 'createManyAndReturn']);

function fakeTable(): FakeTable {
  const methods: FakeTable = {};
  return new Proxy(methods, {
    get(target, name: string) {
      if (typeof name !== 'string' || name === 'then') return undefined;
      target[name] ??= jest.fn(async () => (LISTS.has(name) ? [] : undefined));
      return target[name];
    },
  });
}

/** A database with every table and method faked. */
export function fakeDb(): FakeDb {
  const tables: Record<string, unknown> = {
    $queryRaw: jest.fn(async () => []),
    $executeRaw: jest.fn(async () => 0),
    $queryRawUnsafe: jest.fn(async () => []),
    $executeRawUnsafe: jest.fn(async () => 0),
  };
  return new Proxy(tables, {
    get(target, name: string) {
      if (typeof name !== 'string' || name === 'then') return undefined;
      target[name] ??= fakeTable();
      return target[name];
    },
  }) as FakeDb;
}

/**
 * A service's PrismaService: forOrganization / forAllOrganizations / $transaction run the work
 * on `db` at once; the tables can also be used directly (prisma.student.findMany).
 */
export function fakePrisma(db: FakeDb = fakeDb()) {
  const helpers = {
    db,
    forOrganization: jest.fn((_organizationId: string, work: (db: FakeDb) => unknown) =>
      Promise.resolve(work(db)),
    ),
    forAllOrganizations: jest.fn((work: (db: FakeDb) => unknown) => Promise.resolve(work(db))),
    $transaction: jest.fn((work: unknown) =>
      typeof work === 'function'
        ? Promise.resolve((work as (db: FakeDb) => unknown)(db))
        : Promise.all(work as unknown[]),
    ),
  };
  return new Proxy(helpers as typeof helpers & FakeDb, {
    get(target, name: string) {
      if (name in target) return target[name as keyof typeof target];
      return db[name];
    },
  });
}

/** Any class with every method faked: fake<StudentsClient>(). Set answers with mockResolvedValue. */
export function fake<T>(base: Partial<Record<keyof T, unknown>> = {}): jest.Mocked<T> {
  const methods: Record<string, unknown> = { ...base };
  return new Proxy(methods, {
    get(target, name: string) {
      if (typeof name !== 'string' || name === 'then') return undefined;
      target[name] ??= jest.fn();
      return target[name];
    },
  }) as jest.Mocked<T>;
}

export const ORG = '0193a000-0000-7000-8000-000000000001';
export const OTHER_ORG = '0193a000-0000-7000-8000-000000000002';
export const BRANCH = '0193b000-0000-7000-8000-000000000001';
export const OTHER_BRANCH = '0193b000-0000-7000-8000-000000000002';

/**
 * A staff user of ORG. `permissions` apply to the whole organization unless `branchId` is given:
 *   staff(['students.student.view'])                         everywhere
 *   staff(['students.student.view'], { branchId: BRANCH })   only at BRANCH
 */
export function staff(
  permissions: string[] = [],
  options: { branchId?: string | null; admin?: boolean } & Partial<CurrentUser> = {},
): CurrentUser {
  const { branchId = null, admin = false, ...rest } = options;
  return {
    type: 'user',
    id: '0193c000-0000-7000-8000-000000000001',
    name: 'Asha Rao',
    email: 'asha@example.in',
    sessionId: 'session-1',
    mustChangePassword: false,
    twoFactor: null,
    organizationId: ORG,
    kind: 'staff',
    studentIds: [],
    roleNames: [admin ? 'Organization admin' : 'Staff'],
    permissions,
    grants: [{ roleName: admin ? 'Organization admin' : 'Staff', permissions, branchId }],
    isOrganizationAdmin: admin,
    enabledModules: ['academic', 'students', 'attendance', 'portal', 'imports', 'evaluation'],
    ...rest,
  };
}

/** A parent's portal login, linked to `studentIds`. */
export function parent(studentIds: string[], rest: Partial<CurrentUser> = {}): CurrentUser {
  return staff([], {
    id: '0193c000-0000-7000-8000-000000000009',
    name: 'Ravi Kumar',
    kind: 'parent',
    studentIds,
    roleNames: [],
    grants: [],
    ...rest,
  });
}

/** The platform's super admin. */
export function superAdmin(rest: Partial<CurrentUser> = {}): CurrentUser {
  return {
    type: 'super_admin',
    id: '0193c000-0000-7000-8000-0000000000aa',
    name: 'Platform Admin',
    email: 'admin@eduplatform.local',
    sessionId: 'session-sa',
    mustChangePassword: false,
    twoFactor: 'on',
    organizationId: null,
    kind: null,
    studentIds: [],
    roleNames: [],
    permissions: [],
    grants: [],
    isOrganizationAdmin: false,
    enabledModules: [],
    ...rest,
  };
}

/**
 * Builds a service's whole module tree (every controller and service wired as in the running
 * app) with its database replaced by fakePrisma(), so a wiring mistake fails a unit test.
 */
export async function compileService(
  appModule: unknown,
  prismaService: unknown | null,
): Promise<import('@nestjs/testing').TestingModule> {
  const { Test } = await import('@nestjs/testing');
  let builder = Test.createTestingModule({ imports: [appModule as never] });
  if (prismaService) builder = builder.overrideProvider(prismaService).useValue(fakePrisma());
  return builder.compile();
}

/**
 * Checks that controller routes hand their input to the service, and give back its answer:
 *
 *   routes(controller, service, [
 *     ['get', [id], 'get', [id]],          // controller.get(id) → service.get(id)
 *   ]);
 *
 * Each row: controller method, its arguments, the service method, the arguments it must get.
 */
export function routes(
  controller: object,
  service: Record<string, jest.Mock>,
  cases: [route: string, args: unknown[], serviceMethod: string, expected: unknown[]][],
) {
  return Promise.all(
    cases.map(async ([route, args, serviceMethod, expected]) => {
      const answer = { from: `${serviceMethod}` };
      service[serviceMethod].mockResolvedValueOnce(answer);
      const result = await (controller as Record<string, (...a: unknown[]) => unknown>)[route](
        ...args,
      );
      expect(service[serviceMethod]).toHaveBeenCalledWith(...expected);
      return { route, result, answer };
    }),
  ).then((rows) =>
    rows.forEach(({ result, answer }) => {
      if (result !== undefined) expect(result).toEqual(answer);
    }),
  );
}
