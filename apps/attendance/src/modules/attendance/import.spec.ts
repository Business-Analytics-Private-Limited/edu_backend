/**
 * Unit tests of importing attendance from a CSV file (ADR-0039) on an in-memory database: the
 * check step, every reason a row is excluded, saving with an import record (ATT-0001 ...),
 * corrections, period-wise branches, and the list of imports. "Today" is Thursday 2026-12-03.
 */
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { StudentsClient } from '@app/common/clients/students.client';
import { academicWorld, SECTION_A, YEAR } from '@app/common/testing/academic-world';
import { BRANCH, fake, fakePrisma, ORG, OTHER_BRANCH, staff } from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { AttendanceImportService, readDay, runCode } from './attendance-import.service';
import { AttendanceSettingsService } from './attendance-settings.service';

const TODAY = '2026-12-03';
const importer = staff(['attendance.record.import'], { branchId: BRANCH });
const admin = staff([
  'attendance.record.import',
  'attendance.record.correct',
  'attendance.record.unlock',
  'attendance.policy.update',
]);
const northImporter = staff(['attendance.record.import'], { branchId: OTHER_BRANCH });

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(`${TODAY}T06:00:00Z`),
    doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'],
  });
});
afterAll(() => jest.useRealTimers());

function setup() {
  const world = academicWorld();
  const db = memoryDb({}, schemaOf('attendance'));
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  const students = fake<StudentsClient>();
  const all = [
    { id: 'ravi', admissionNo: 'A1', fullName: 'Ravi', branchId: BRANCH },
    { id: 'sita', admissionNo: 'A2', fullName: 'Sita', branchId: BRANCH },
    { id: 'gita', admissionNo: 'N1', fullName: 'Gita', branchId: OTHER_BRANCH },
  ];
  students.byAdmissionNos.mockImplementation(
    async (_o, nos: string[]) =>
      all.filter((s) => nos.some((n) => n.toLowerCase() === s.admissionNo.toLowerCase())) as never,
  );
  // Sita joined on 2 December.
  students.placementOn.mockImplementation(
    async (_o, id: string, date: Date) =>
      (id === 'sita' && date < new Date('2026-12-02')
        ? null
        : { classId: SECTION_A, academicYearId: YEAR, branchId: BRANCH }) as never,
  );
  const settings = new AttendanceSettingsService(
    prisma as never,
    audit,
    world.academic,
    world.tenant,
  );
  const service = new AttendanceImportService(
    prisma as never,
    audit,
    settings,
    students,
    world.academic,
  );
  return { world, db, audit, settings, service };
}

const row = (admissionNo: string, date: string, status: string, extra: object = {}) => ({
  admissionNo,
  date,
  status,
  ...extra,
});
const file = (rows: object[], extra: object = {}) =>
  ({ branchId: BRANCH, fileName: 'dec.csv', rows, ...extra }) as never;

describe('readDay and runCode', () => {
  it('reads both date styles', () => {
    expect(readDay(' 3/12/2026 ')).toBe('2026-12-03');
    expect(readDay('03.12.2026')).toBe('2026-12-03');
    expect(readDay('2026-12-03')).toBe('2026-12-03');
    expect(readDay('31/02/2026')).toBeNull();
    expect(runCode(7)).toBe('ATT-0007');
  });
});

describe('AttendanceImportService', () => {
  it('checks a file and says why rows are excluded', async () => {
    const { service } = setup();
    const result = await service.run(
      ORG,
      file(
        [
          row('a1', '01/12/2026', 'P'),
          row('X9', TODAY, 'P'),
          row('N1', TODAY, 'P'),
          row('A1', 'yesterday', 'P'),
          row('A1', '2026-12-04', 'P'),
          row('A1', '2026-11-29', 'P'),
          row('A1', '2026-11-02', 'P'),
          row('A1', TODAY, 'maybe'),
          row('A1', TODAY, 'P', { period: '2' }),
          row('A1', '2026-12-01', 'A'),
          row('A2', '2026-12-01', 'P'),
        ],
        { dryRun: true },
      ),
      importer,
    );
    expect(result).toMatchObject({ dryRun: true, total: 11, valid: 1 });
    expect(result.excluded.map((e) => [e.row, e.problem])).toEqual([
      [3, 'No student with this admission number at this branch'],
      [4, 'No student with this admission number at this branch'],
      [5, 'The date is not a date (use 2026-12-03 or 03/12/2026)'],
      [6, 'A future day'],
      [7, 'Not a working day: Sunday (weekly off)'],
      [8, 'Locked: more than 7 day(s) back'],
      [9, 'The status must be P, A, L, H or LV'],
      [10, 'This branch marks the whole day: leave the period empty'],
      [11, 'The same student, day and period appear twice in the file'],
      [12, 'The student was not in a section that day'],
    ]);
    expect((result as { preview: object[] }).preview).toEqual([
      { row: 2, student: 'Ravi', date: '2026-12-01', period: 0, status: 'PRESENT' },
    ]);
  });

  it('saves the valid rows with an import record, and lists imports', async () => {
    const { service, db, audit } = setup();
    const first = await service.run(
      ORG,
      file([
        row('A1', TODAY, 'P', { remark: ' ok ' }),
        row('A2', TODAY, 'A'),
        row('X', TODAY, 'P'),
      ]),
      importer,
    );
    expect(first).toMatchObject({ dryRun: false, code: 'ATT-0001', total: 3, saved: 2 });
    expect(
      db.rows.attendanceRecord.map((r) => [r.studentId, r.status, r.source, r.remark]),
    ).toEqual([
      ['ravi', 'PRESENT', 'IMPORT', 'ok'],
      ['sita', 'ABSENT', 'IMPORT', null],
    ]);
    expect(audit.log).toHaveBeenCalledWith(
      expect.anything(),
      importer,
      expect.objectContaining({
        action: 'import attendance',
        details: expect.objectContaining({ code: 'ATT-0001', saved: 2, excluded: 1 }),
      }),
    );
    // Today's change needs no correction right; the same mark again saves nothing.
    const second = await service.run(
      ORG,
      file([row('A1', TODAY, 'P', { remark: 'ok' }), row('A2', TODAY, 'P')]),
      importer,
    );
    expect(second).toMatchObject({ code: 'ATT-0002', saved: 1 });
    const list = await service.list(ORG, {} as never, importer);
    expect(list.map((r) => [r.code, r.rowsSaved, r.excludedCount])).toEqual([
      ['ATT-0002', 1, 0],
      ['ATT-0001', 2, 1],
    ]);
    expect(await service.list(ORG, {} as never, northImporter)).toEqual([]);
    expect(await service.list(ORG, { branchId: BRANCH } as never, admin)).toHaveLength(2);
    expect(await service.get(ORG, (first as { id: string }).id, importer)).toMatchObject({
      code: 'ATT-0001',
      fileName: 'dec.csv',
    });
    await expect(service.get(ORG, (first as { id: string }).id, northImporter)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('needs the right to correct past marks, and to unlock old days', async () => {
    const { service } = setup();
    await service.run(ORG, file([row('A1', '2026-12-01', 'P')]), importer);
    const refused = await service.run(
      ORG,
      file([row('A1', '2026-12-01', 'A')], { dryRun: true }),
      importer,
    );
    expect(refused.excluded).toEqual([
      {
        row: 2,
        admissionNo: 'A1',
        date: '2026-12-01',
        problem: 'Already marked; changing a past day needs the right to correct',
      },
    ]);
    await expect(service.run(ORG, file([row('A1', '2026-12-01', 'A')]), importer)).rejects.toThrow(
      'No valid rows to import',
    );
    expect(
      await service.run(
        ORG,
        file([row('A1', '2026-12-01', 'A'), row('A1', '2026-11-02', 'P')]),
        admin,
      ),
    ).toMatchObject({ saved: 2 });
  });

  it('takes periods where the branch marks per period, and works out the day', async () => {
    const { service, settings, db } = setup();
    await settings.update(ORG, { branchId: BRANCH, markingMode: 'PERIOD' } as never, admin);
    const noPeriods = await service.run(
      ORG,
      file([row('A1', TODAY, 'P')], { dryRun: true }),
      importer,
    );
    expect(noPeriods.excluded[0].problem).toBe(
      'Give a period (none set up): this branch marks per period',
    );
    db.rows.attendancePeriod = [
      {
        organizationId: ORG,
        branchId: BRANCH,
        number: 1,
        name: 'I',
        startsAt: '09:00',
        endsAt: '10:00',
      },
      {
        organizationId: ORG,
        branchId: BRANCH,
        number: 2,
        name: 'II',
        startsAt: '10:00',
        endsAt: '11:00',
      },
    ];
    const r = await service.run(
      ORG,
      file([
        row('A1', TODAY, 'P', { period: '1' }),
        row('A1', TODAY, 'A', { period: '2' }),
        row('A1', TODAY, 'P'),
      ]),
      importer,
    );
    expect(r).toMatchObject({ saved: 2 });
    expect(r.excluded[0].problem).toBe('Give a period (1, 2): this branch marks per period');
    expect(db.rows.attendanceRecord.find((x) => x.isCurrent && x.period === 0)).toMatchObject({
      studentId: 'ravi',
      status: 'PRESENT',
    });
  });

  it('works with an empty or dateless file, and refuses other branches', async () => {
    const { service, world } = setup();
    expect(
      await service.run(ORG, file([row('A1', 'x', 'P')], { dryRun: true }), importer),
    ).toMatchObject({ valid: 0 });
    await expect(service.run(ORG, file([], { branchId: OTHER_BRANCH }), importer)).rejects.toThrow(
      ForbiddenException,
    );
    world.branches[0].status = 'INACTIVE';
    await expect(service.run(ORG, file([]), importer)).rejects.toThrow('Branch Main is inactive');
  });
});
