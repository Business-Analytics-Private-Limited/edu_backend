/**
 * Unit tests of the typed clients: each method calls the right service and path, and turns the
 * answer into what the caller expects (Maps, Dates, single values). Short-cuts that need no call
 * (empty lists) are checked too.
 */
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ORG, BRANCH, staff } from '../testing/fakes';
import { AcademicClient } from './academic.client';
import { AttendanceClient } from './attendance.client';
import { EvaluationClient } from './evaluation.client';
import { FilesClient } from './files.client';
import { IdentityClient } from './identity.client';
import { StudentsClient } from './students.client';
import { TenantClient } from './tenant.client';
import type { ServiceClient } from './service-client';

const user = staff();
const day = new Date('2026-07-01T00:00:00Z');

/** A ServiceClient that answers `answer` and remembers what was asked. */
function serviceClient(answer: unknown = undefined) {
  const call = jest.fn(async (..._args: unknown[]) => answer);
  const client = {
    get: jest.fn((...a: unknown[]) => call('GET', ...a)),
    post: jest.fn((...a: unknown[]) => call('POST', ...a)),
    patch: jest.fn((...a: unknown[]) => call('PATCH', ...a)),
    put: jest.fn((...a: unknown[]) => call('PUT', ...a)),
    delete: jest.fn((...a: unknown[]) => call('DELETE', ...a)),
    raw: jest.fn(),
  };
  return { client: client as unknown as ServiceClient, call };
}

type Case = [
  method: string,
  args: unknown[],
  answer: unknown,
  verb: string,
  path: string,
  result?: unknown,
];

function check(make: (c: ServiceClient) => object, service: string, cases: Case[]) {
  // Rest parameters: rows have different lengths, and jest must not take one for `done`.
  it.each(cases)('%s calls the service', async (...row: Case) => {
    const [method, args, answer, verb, path, result] = row;
    const { client, call } = serviceClient(answer);
    const target = make(client) as Record<string, (...a: unknown[]) => Promise<unknown>>;
    const got = await target[method](...args);
    expect(call.mock.calls[0].slice(0, 3)).toEqual([verb, service, path]);
    if (result !== undefined) expect(got).toEqual(result);
  });
}

describe('TenantClient', () => {
  check((c) => new TenantClient(c), 'tenant', [
    ['organization', [ORG], { id: ORG }, 'GET', `/internal/organizations/${ORG}`, { id: ORG }],
    [
      'updateSettings',
      [ORG, { timeZone: 'Asia/Kolkata' }],
      {},
      'PATCH',
      `/internal/organizations/${ORG}/settings`,
    ],
    ['organizationIds', [], [ORG], 'GET', '/internal/organizations', [ORG]],
    [
      'organizationNames',
      [[ORG]],
      [{ id: ORG, name: 'A' }],
      'GET',
      '/internal/organizations/names',
      new Map([[ORG, 'A']]),
    ],
  ]);

  it('needs no call for no names', async () => {
    const { client, call } = serviceClient();
    await expect(new TenantClient(client).organizationNames([])).resolves.toEqual(new Map());
    expect(call).not.toHaveBeenCalled();
  });
});

describe('IdentityClient', () => {
  const o = `/internal/organizations/${ORG}`;
  check((c) => new IdentityClient(c), 'identity', [
    [
      'setupOrganization',
      [ORG, { name: 'A', email: 'a@x.in', password: 'p' }, user],
      {},
      'POST',
      `${o}/setup`,
    ],
    ['removeOrganization', [ORG], undefined, 'DELETE', o],
    ['emailInUse', ['a@x.in'], { inUse: true }, 'GET', '/internal/emails', true],
    ['organizationSummary', [ORG], { users: 1 }, 'GET', `${o}/summary`, { users: 1 }],
    ['userCounts', [[ORG]], { [ORG]: 3 }, 'GET', '/internal/organizations/users', { [ORG]: 3 }],
    ['staffTotal', [], { staff: 7 }, 'GET', '/internal/stats', 7],
    ['dashboard', [ORG, null], { users: 1 }, 'GET', `${o}/dashboard`],
    ['dashboard', [ORG, [BRANCH]], { users: 1 }, 'GET', `${o}/dashboard`],
    ['rolesAtBranch', [ORG, BRANCH], { count: 2 }, 'GET', `${o}/branches/${BRANCH}/roles`, 2],
    ['staffAtBranch', [ORG, BRANCH], [], 'GET', `${o}/staff`, []],
    ['staffBranches', [ORG, 'u1'], [BRANCH], 'GET', `${o}/staff/u1/branches`, [BRANCH]],
    ['findStaff', [ORG, 'u1'], { staff: { id: 'u1' } }, 'GET', `${o}/staff/u1`, { id: 'u1' }],
    [
      'userNames',
      [ORG, ['u1', 'u1']],
      [{ id: 'u1', name: 'A' }],
      'GET',
      `${o}/user-names`,
      new Map([['u1', 'A']]),
    ],
    [
      'createPortalLogin',
      [ORG, { kind: 'PARENT', name: 'P', email: 'p@x.in', password: 'x' }, user],
      {},
      'POST',
      `${o}/portal-logins`,
    ],
    ['portalLogins', [ORG, { studentIds: ['s1'] }], [], 'GET', `${o}/portal-logins`, []],
    ['deletePortalLogin', [ORG, 'u1', user], undefined, 'DELETE', `${o}/portal-logins/u1`],
    [
      'deactivatePortalLogins',
      [ORG, { studentIds: ['s1'], guardianIds: [] }],
      { count: 1 },
      'POST',
      `${o}/portal-logins/deactivate`,
      1,
    ],
  ]);

  it('needs no call for nothing to look up', async () => {
    const { client, call } = serviceClient();
    const identity = new IdentityClient(client);
    await expect(identity.userNames(ORG, [])).resolves.toEqual(new Map());
    await expect(identity.portalLogins(ORG, {})).resolves.toEqual([]);
    expect(call).not.toHaveBeenCalled();
  });
});

describe('StudentsClient', () => {
  const o = `/internal/organizations/${ORG}`;
  check((c) => new StudentsClient(c), 'students', [
    ['guardianStudentIds', [ORG, 'g1'], ['s1'], 'GET', `${o}/guardians/g1/student-ids`, ['s1']],
    ['dashboard', [ORG, null], { current: 1 }, 'GET', `${o}/dashboard`],
    ['dashboard', [ORG, [BRANCH]], { current: 1 }, 'GET', `${o}/dashboard`],
    ['usage', [ORG], { students: 0 }, 'GET', `${o}/usage`],
    ['currentPerBranch', [ORG], {}, 'GET', `${o}/current-per-branch`],
    ['placedIn', [ORG, 'c1', 'y1', day], [], 'POST', `${o}/lookups/placed-in`],
    [
      'countsBySection',
      [ORG, BRANCH, 'y1', day],
      { c1: 3 },
      'POST',
      `${o}/lookups/counts-by-section`,
      new Map([['c1', 3]]),
    ],
    ['countsAtBranches', [ORG, [BRANCH], 'y1', day], [], 'POST', `${o}/lookups/counts-at-branches`],
    [
      'placementOn',
      [ORG, 's1', day],
      { placement: null },
      'POST',
      `${o}/lookups/placement-on`,
      null,
    ],
    ['find', [ORG, 's1'], { student: { id: 's1' } }, 'POST', `${o}/lookups/find`, { id: 's1' }],
    ['many', [ORG, ['s1']], [], 'POST', `${o}/lookups/many`],
    ['byAdmissionNos', [ORG, ['A1']], [], 'POST', `${o}/lookups/by-admission-nos`],
    [
      'rollNos',
      [ORG, 'c1', ['s1']],
      { s1: '7' },
      'POST',
      `${o}/lookups/roll-nos`,
      new Map([['s1', '7']]),
    ],
    ['activeAt', [ORG, null, day], [], 'POST', `${o}/lookups/active-at`],
    [
      'contactsOf',
      [ORG, ['s1']],
      { s1: { phone: '9', email: null } },
      'POST',
      `${o}/lookups/contacts`,
      new Map([['s1', { phone: '9', email: null }]]),
    ],
    [
      'placementsDuring',
      [ORG, 'y1', ['c1'], day, day],
      [],
      'POST',
      `${o}/lookups/placements-during`,
    ],
    ['portalStudents', [ORG, ['s1']], [], 'POST', `${o}/lookups/portal-students`],
  ]);

  it('needs no call for empty lists', async () => {
    const { client, call } = serviceClient();
    const students = new StudentsClient(client);
    await expect(students.many(ORG, [])).resolves.toEqual([]);
    await expect(students.byAdmissionNos(ORG, [])).resolves.toEqual([]);
    await expect(students.rollNos(ORG, 'c1', [])).resolves.toEqual(new Map());
    await expect(students.contactsOf(ORG, [])).resolves.toEqual(new Map());
    await expect(students.placementsDuring(ORG, 'y', [], day, day)).resolves.toEqual([]);
    await expect(students.portalStudents(ORG, [])).resolves.toEqual([]);
    expect(call).not.toHaveBeenCalled();
  });
});

describe('AcademicClient', () => {
  const o = `/internal/organizations/${ORG}`;
  const year = { id: 'y1', name: '2026-27', startsOn: '2026-06-01', endsOn: '2027-03-31' };
  const asYear = { ...year, startsOn: new Date('2026-06-01'), endsOn: new Date('2027-03-31') };
  check((c) => new AcademicClient(c, {} as TenantClient), 'academic', [
    ['branches', [ORG], [], 'GET', `${o}/branches`, []],
    ['branch', [ORG, BRANCH], { id: BRANCH }, 'GET', `${o}/branches/${BRANCH}`],
    [
      'setupOrganization',
      [ORG, { type: 'SCHOOL', branches: [] }, user],
      undefined,
      'POST',
      `${o}/setup`,
    ],
    ['removeOrganization', [ORG], undefined, 'DELETE', o],
    ['changeType', [ORG, 'SCHOOL', user], undefined, 'POST', `${o}/change-type`],
    ['organizationSummary', [ORG], { classes: 1 }, 'GET', `${o}/summary`],
    ['branchCounts', [[ORG]], {}, 'GET', '/internal/organizations/branch-counts'],
    ['branchTotal', [], { branches: 4 }, 'GET', '/internal/stats', 4],
    ['classes', [ORG], [], 'GET', `${o}/classes`, []],
    ['academicYears', [ORG, ['y1', 'y1']], [year], 'GET', `${o}/academic-years`, [asYear]],
    ['academicYear', [ORG, 'y1'], [year], 'GET', `${o}/academic-years`, asYear],
    ['academicYear', [ORG, 'y9'], [], 'GET', `${o}/academic-years`, null],
    ['yearOn', [ORG, day], { year }, 'GET', `${o}/academic-years/on`, asYear],
    ['yearOn', [ORG, day], { year: null }, 'GET', `${o}/academic-years/on`, null],
    ['subjects', [ORG, { ids: ['m'] }], [], 'GET', `${o}/subjects`],
    ['subjects', [ORG], [], 'GET', `${o}/subjects`],
    ['chapters', [ORG, { ids: ['c'] }], [], 'GET', `${o}/chapters`],
    ['chapters', [ORG], [], 'GET', `${o}/chapters`],
    ['classSubjects', [ORG], [], 'GET', `${o}/class-subjects`],
    ['holidays', [ORG, BRANCH, day, day], [{ ...year, id: 'h' }], 'GET', `${o}/holidays`],
  ]);

  it('needs no call for empty id lists', async () => {
    const { client, call } = serviceClient();
    const academic = new AcademicClient(client, {} as TenantClient);
    await expect(academic.academicYears(ORG, [])).resolves.toEqual([]);
    await expect(academic.subjects(ORG, { ids: [] })).resolves.toEqual([]);
    await expect(academic.chapters(ORG, { ids: [] })).resolves.toEqual([]);
    expect(call).not.toHaveBeenCalled();
  });

  describe('sections', () => {
    const classes = [
      {
        id: 'junior',
        parentId: null,
        branchId: null,
        level: 1,
        name: 'Junior',
        sortOrder: 0,
        isActive: true,
        placeholder: false,
      },
      {
        id: 'mpc',
        parentId: 'junior',
        branchId: null,
        level: 2,
        name: 'MPC',
        sortOrder: 0,
        isActive: true,
        placeholder: false,
      },
      {
        id: 'jee',
        parentId: 'mpc',
        branchId: null,
        level: 3,
        name: 'JEE',
        sortOrder: 0,
        isActive: true,
        placeholder: false,
      },
      {
        id: 'b',
        parentId: 'jee',
        branchId: BRANCH,
        level: 4,
        name: 'B',
        sortOrder: 0,
        isActive: true,
        placeholder: false,
      },
      {
        id: 'a',
        parentId: 'jee',
        branchId: BRANCH,
        level: 4,
        name: 'A',
        sortOrder: 0,
        isActive: true,
        placeholder: false,
      },
      {
        id: 'old',
        parentId: 'jee',
        branchId: BRANCH,
        level: 4,
        name: 'Old',
        sortOrder: 0,
        isActive: false,
        placeholder: false,
      },
    ];
    const tenant = {
      organization: jest.fn().mockResolvedValue({ type: 'INTERMEDIATE', weeklyOffDays: [0] }),
    };
    const academic = () => new AcademicClient(serviceClient(classes).client, tenant as never);

    it('finds a section with its branch', async () => {
      await expect(academic().section(ORG, 'a')).resolves.toMatchObject({
        id: 'a',
        branchId: BRANCH,
      });
    });

    it('refuses a class that is not a section, or none', async () => {
      await expect(academic().section(ORG, 'mpc', 'Pick a section')).rejects.toThrow(
        new BadRequestException('Pick a section'),
      );
      await expect(academic().section(ORG, 'nope')).rejects.toThrow(NotFoundException);
    });

    it("lists a branch's active sections by name", async () => {
      await expect(academic().sectionsOf(ORG, BRANCH)).resolves.toEqual([
        { id: 'a', name: 'Junior › MPC › JEE › A' },
        { id: 'b', name: 'Junior › MPC › JEE › B' },
      ]);
    });

    it("reads the organization's weekly off days", async () => {
      await expect(academic().weeklyOffDays(ORG)).resolves.toEqual([0]);
    });
  });
});

describe('EvaluationClient', () => {
  const o = `/internal/organizations/${ORG}`;
  check((c) => new EvaluationClient(c), 'evaluation', [
    ['chapterUsage', [ORG, 'ch1'], { examSubjects: 2 }, 'GET', `${o}/chapters/ch1/usage`, 2],
    ['portalExams', [ORG, 's1'], [], 'GET', `${o}/students/s1/exams`, []],
    ['portalResult', [ORG, 's1', 'e1'], {}, 'GET', `${o}/students/s1/exams/e1`],
  ]);

  it('reads a report card PDF and its file name', async () => {
    const raw = jest
      .fn()
      .mockResolvedValue(
        new Response('PDF', {
          headers: { 'x-file-name': encodeURIComponent('Ravi – Term 1.pdf') },
        }),
      );
    const client = { raw } as unknown as ServiceClient;
    const card = await new EvaluationClient(client).portalReportCard(ORG, 's1', 'e1');
    expect(card.fileName).toBe('Ravi – Term 1.pdf');
    expect(card.pdf.toString()).toBe('PDF');
    raw.mockResolvedValue(new Response('PDF'));
    await expect(
      new EvaluationClient(client).portalReportCard(ORG, 's1', 'e1'),
    ).resolves.toMatchObject({
      fileName: 'report-card.pdf',
    });
  });
});

describe('AttendanceClient', () => {
  const o = `/internal/organizations/${ORG}`;
  check((c) => new AttendanceClient(c), 'attendance', [
    [
      'studentRecordCount',
      [ORG, 's1'],
      { records: 4 },
      'GET',
      `${o}/students/s1/attendance-usage`,
      4,
    ],
    [
      'forStudent',
      [ORG, 's1', '2026-06-01', '2026-06-30'],
      { counts: {} },
      'GET',
      `${o}/students/s1/attendance`,
    ],
    [
      'requestLeave',
      [user, 's1', { fromDate: '2026-12-10', toDate: '2026-12-10', reason: 'Fever' }],
      {},
      'POST',
      `${o}/students/s1/leave-requests`,
    ],
  ]);
});

describe('FilesClient', () => {
  const upload = {
    originalname: 'tc.pdf',
    mimetype: 'application/pdf',
    size: 3,
    buffer: Buffer.from('abc'),
  };

  it('saves a file as base64 for the person', async () => {
    const { client, call } = serviceClient({ id: 'f1' });
    await expect(new FilesClient(client).save(ORG, upload, user)).resolves.toEqual({ id: 'f1' });
    expect(call.mock.calls[0]).toEqual([
      'POST',
      'files',
      '/internal/files',
      { as: user, body: { organizationId: ORG, originalName: 'tc.pdf', contentBase64: 'YWJj' } },
    ]);
  });

  it('refuses no file, an empty one and one over 5 MB', () => {
    const files = new FilesClient(serviceClient().client);
    expect(() => files.save(ORG, undefined, user)).toThrow('Choose a file');
    expect(() => files.save(ORG, { ...upload, size: 0 }, user)).toThrow('Choose a file');
    expect(() => files.save(ORG, { ...upload, size: 6 * 1024 * 1024 }, user)).toThrow('5 MB');
  });

  it('opens and reads a file', async () => {
    const get = jest.fn().mockResolvedValue({ id: 'f1', originalName: 'tc.pdf' });
    const raw = jest.fn(async () => new Response('bytes'));
    const files = new FilesClient({ get, raw } as unknown as ServiceClient);
    const opened = await files.open('f1', user);
    expect(opened.file.originalName).toBe('tc.pdf');
    const chunks: Buffer[] = [];
    for await (const chunk of opened.stream) chunks.push(Buffer.from(chunk));
    expect(Buffer.concat(chunks).toString()).toBe('bytes');
    await expect(files.read('f1', null)).resolves.toEqual(Buffer.from('bytes'));
  });

  it('removes files one by one and only warns when one fails', async () => {
    const del = jest.fn().mockRejectedValueOnce(new Error('gone')).mockResolvedValue(undefined);
    await new FilesClient({ delete: del } as unknown as ServiceClient).remove(['f1', 'f2'], user);
    expect(del).toHaveBeenCalledTimes(2);
  });
});
