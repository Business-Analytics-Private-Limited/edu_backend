/**
 * Unit tests of attendance registers (ADR-0021, ADR-0039) on an in-memory database: the register
 * of a section on a day or period, marking, the lock, corrections, students who moved section,
 * bulk marking, a record's history, a branch's day, and the section and student reports.
 * "Today" is Thursday 2026-12-03 in India.
 */
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { StudentsClient } from '@app/common/clients/students.client';
import {
  academicWorld,
  OTHER_SECTION,
  SECTION_2A,
  SECTION_A,
  SECTION_B,
  YEAR,
} from '@app/common/testing/academic-world';
import { BRANCH, fake, fakePrisma, ORG, OTHER_BRANCH, staff } from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { AttendanceSettingsService } from './attendance-settings.service';
import { AttendanceService } from './attendance.service';
import { parseDay } from './working-days';

const TODAY = '2026-12-03';
const MARK = ['attendance.record.view', 'attendance.record.mark'];
const teacher = staff(MARK, { branchId: BRANCH });
const admin = staff([
  ...MARK,
  'attendance.record.correct',
  'attendance.record.unlock',
  'attendance.report.view',
  'attendance.policy.update',
]);
const corrector = staff([...MARK, 'attendance.record.correct'], { branchId: BRANCH });
const northTeacher = staff(MARK, { branchId: OTHER_BRANCH });
const nobody = staff([]);

const STUDENTS = [
  {
    studentId: 'ravi',
    fullName: 'Ravi',
    admissionNo: 'A1',
    rollNo: '1',
    classId: SECTION_A,
    branchId: BRANCH,
  },
  {
    studentId: 'sita',
    fullName: 'Sita',
    admissionNo: 'A2',
    rollNo: '2',
    classId: SECTION_A,
    branchId: BRANCH,
  },
  {
    studentId: 'anil',
    fullName: 'Anil',
    admissionNo: 'B1',
    rollNo: '1',
    classId: SECTION_B,
    branchId: BRANCH,
  },
  {
    studentId: 'gita',
    fullName: 'Gita',
    admissionNo: 'N1',
    rollNo: '1',
    classId: OTHER_SECTION,
    branchId: OTHER_BRANCH,
  },
];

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
  const placed = STUDENTS.map((s) => ({ ...s }));
  students.placedIn.mockImplementation(
    async (_o, classId: string) => placed.filter((s) => s.classId === classId) as never,
  );
  students.find.mockImplementation(async (_o, id: string) => {
    const s = placed.find((p) => p.studentId === id);
    return (s ? { ...s, id: s.studentId } : null) as never;
  });
  students.many.mockImplementation(
    async (_o, ids: string[]) =>
      placed
        .filter((s) => ids.includes(s.studentId))
        .map((s) => ({ ...s, id: s.studentId })) as never,
  );
  students.rollNos.mockImplementation(
    async (_o, _c, ids: string[]) =>
      new Map(
        placed.filter((s) => ids.includes(s.studentId)).map((s) => [s.studentId, s.rollNo]),
      ) as never,
  );
  students.countsBySection.mockImplementation(
    async () =>
      new Map([
        [SECTION_A, 2],
        [SECTION_B, 1],
      ]) as never,
  );
  const settings = new AttendanceSettingsService(
    prisma as never,
    audit,
    world.academic,
    world.tenant,
  );
  const service = new AttendanceService(prisma as never, audit, world.academic, students, settings);
  return { world, db, audit, students, placed, settings, service };
}

const entries = (...list: [string, string, string?][]) =>
  list.map(([studentId, status, remark]) => ({ studentId, status, remark }));
const markA = (env: ReturnType<typeof setup>, date = TODAY, who = teacher, extra: object = {}) =>
  env.service.mark(
    ORG,
    {
      classId: SECTION_A,
      date,
      entries: entries(['ravi', 'PRESENT'], ['sita', 'ABSENT']),
      ...extra,
    } as never,
    who,
  );

/** The branch marks per period, with periods 1 and 2. */
async function perPeriod(env: ReturnType<typeof setup>) {
  await env.settings.update(ORG, { branchId: BRANCH, markingMode: 'PERIOD' } as never, admin);
  env.db.rows.attendancePeriod = [
    {
      id: 'p1',
      organizationId: ORG,
      branchId: BRANCH,
      number: 1,
      name: 'First',
      startsAt: '09:00',
      endsAt: '09:45',
    },
    {
      id: 'p2',
      organizationId: ORG,
      branchId: BRANCH,
      number: 2,
      name: 'Second',
      startsAt: '09:45',
      endsAt: '10:30',
    },
  ];
}

describe('the register', () => {
  it("shows today's register before and after marking", async () => {
    const env = setup();
    const before = await env.service.roster(ORG, SECTION_A, TODAY, undefined, teacher);
    expect(before).toMatchObject({
      date: TODAY,
      today: TODAY,
      period: 0,
      markingMode: 'DAILY',
      lockDays: 7,
      locked: false,
      workingDay: true,
      reason: null,
      marked: false,
      lastMarkedBy: null,
      blocked: null,
      academicYear: { id: YEAR, name: '2026-27' },
    });
    expect(before.section).toMatchObject({ id: SECTION_A, branchId: BRANCH });
    expect(before.students.map((s) => [s.studentId, s.status])).toEqual([
      ['ravi', null],
      ['sita', null],
    ]);
    env.db.rows.attendanceLeaveRequest = [
      {
        person: 'STUDENT',
        status: 'APPROVED',
        studentId: 'sita',
        fromDate: parseDay(TODAY),
        toDate: parseDay(TODAY),
        halfDay: false,
      },
    ];
    expect(await markA(env)).toEqual({ marked: 2, changed: 0 });
    const after = await env.service.roster(ORG, SECTION_A, TODAY, undefined, teacher);
    expect(after).toMatchObject({ marked: true, lastMarkedBy: { name: 'Asha Rao' } });
    expect(after.students.find((s) => s.studentId === 'sita')).toMatchObject({
      status: 'ABSENT',
      onLeave: true,
      corrected: false,
      markedIn: null,
      source: 'MANUAL',
    });
  });

  it('is hidden from users without rights at the branch', async () => {
    const env = setup();
    await expect(
      env.service.roster(ORG, SECTION_A, TODAY, undefined, northTeacher),
    ).rejects.toThrow(NotFoundException);
    await expect(
      env.service.roster(
        ORG,
        SECTION_A,
        TODAY,
        undefined,
        staff(['attendance.record.view'], { branchId: BRANCH }),
      ),
    ).resolves.toBeTruthy();
  });

  it('says why a day cannot be marked', async () => {
    const env = setup();
    const blocked = async (day: string, period?: number) =>
      (await env.service.roster(ORG, SECTION_A, day, period, teacher)).blocked;
    expect(await blocked('2026-12-04')).toBe('Attendance cannot be marked for a future day');
    expect(await blocked('2026-11-29')).toBe('Not a working day: Sunday (weekly off)');
    expect(await blocked('2026-05-04')).toBe('No academic year covers this day');
    env.world.years[0].status = 'CLOSED';
    expect(await blocked(TODAY)).toBe('The academic year 2026-27 is closed');
    env.world.years[0].status = 'ACTIVE';
    await perPeriod(env);
    expect(await blocked(TODAY)).toBe('This branch marks attendance per period: choose a period');
    expect(await blocked(TODAY, 1)).toBeNull();
    await expect(blocked(TODAY, 5)).rejects.toThrow('This branch has no period 5');
    await env.settings.update(ORG, { branchId: BRANCH, markingMode: 'DAILY' } as never, admin);
    expect(await blocked(TODAY, 1)).toBe('This branch marks attendance for the whole day');
    await expect(blocked('03-12-2026')).rejects.toThrow('is not a date');
    // No year: an empty register.
    expect(
      (await env.service.roster(ORG, SECTION_A, '2026-05-04', undefined, teacher)).students,
    ).toEqual([]);
  });
});

describe('marking', () => {
  it('refuses what cannot be marked', async () => {
    const env = setup();
    await expect(markA(env, TODAY, northTeacher)).rejects.toThrow(ForbiddenException);
    await expect(markA(env, '2026-12-04')).rejects.toThrow('future day');
    await expect(
      env.service.mark(
        ORG,
        { classId: SECTION_A, date: TODAY, entries: entries(['anil', 'PRESENT']) } as never,
        teacher,
      ),
    ).rejects.toThrow('1 student(s) are not in this section that day');
    await expect(
      env.service.mark(
        ORG,
        {
          classId: SECTION_A,
          date: TODAY,
          entries: entries(['ravi', 'PRESENT'], ['ravi', 'ABSENT']),
        } as never,
        teacher,
      ),
    ).rejects.toThrow('A student appears twice');
    await expect(
      env.service.mark(
        ORG,
        { classId: SECTION_A, date: TODAY, entries: entries(['ravi', 'PRESENT']) } as never,
        teacher,
      ),
    ).rejects.toThrow('Mark every student of the section (1 missing)');
    env.world.branches[0].status = 'INACTIVE';
    await expect(markA(env)).rejects.toThrow(BadRequestException);
  });

  it('changes today without a reason, a past day as a correction with one', async () => {
    const env = setup();
    await markA(env);
    // Saving the same again changes nothing and writes no audit entry.
    env.audit.log.mockClear();
    expect(await markA(env)).toEqual({ marked: 0, changed: 0 });
    expect(env.audit.log).not.toHaveBeenCalled();
    // Today: a change by the teacher, partial is fine once marked.
    expect(
      await env.service.mark(
        ORG,
        { classId: SECTION_A, date: TODAY, entries: entries(['sita', 'LATE', 'Bus']) } as never,
        teacher,
      ),
    ).toEqual({ marked: 0, changed: 1 });
    expect(
      env.db.rows.attendanceRecord.find((r) => r.isCurrent && r.studentId === 'sita'),
    ).toMatchObject({ status: 'LATE', remark: 'Bus', correctionReason: 'Changed the same day' });

    const past = '2026-12-01';
    await markA(env, past);
    const change = { entries: entries(['ravi', 'ABSENT']) };
    await expect(markA(env, past, teacher, change)).rejects.toThrow(ForbiddenException);
    await expect(markA(env, past, corrector, change)).rejects.toThrow(
      "Give a reason for changing a past day's attendance",
    );
    expect(await markA(env, past, corrector, { ...change, reason: ' Wrong tick ' })).toEqual({
      marked: 0,
      changed: 1,
    });
    expect(env.audit.log).toHaveBeenLastCalledWith(
      expect.anything(),
      corrector,
      expect.objectContaining({
        action: 'correct attendance',
        details: expect.objectContaining({ changed: 1, reason: ' Wrong tick ' }),
      }),
    );
  });

  it('locks days older than the lock, unless an admin gives a reason', async () => {
    const env = setup();
    const old = '2026-11-20';
    expect((await env.service.roster(ORG, SECTION_A, old, undefined, teacher)).locked).toBe(true);
    await expect(markA(env, old, corrector)).rejects.toThrow(
      'Days more than 7 day(s) back are locked',
    );
    await expect(markA(env, old, admin)).rejects.toThrow('Give a reason for changing a locked day');
    expect(await markA(env, old, admin, { reason: 'Register found' })).toEqual({
      marked: 2,
      changed: 0,
    });
    expect(env.audit.log).toHaveBeenLastCalledWith(
      expect.anything(),
      admin,
      expect.objectContaining({
        action: 'mark attendance',
        details: expect.objectContaining({ unlocked: true }),
      }),
    );
  });

  it('moves the mark of a student who changed section that day', async () => {
    const env = setup();
    await markA(env);
    // Sita moves to B the same day; B's register shows where she was marked.
    env.placed.find((s) => s.studentId === 'sita')!.classId = SECTION_B;
    const b = await env.service.roster(ORG, SECTION_B, TODAY, undefined, teacher);
    expect(b.marked).toBe(false);
    expect(b.students.find((s) => s.studentId === 'sita')!.markedIn).toContain('A');
    const result = await env.service.mark(
      ORG,
      {
        classId: SECTION_B,
        date: TODAY,
        entries: entries(['anil', 'PRESENT'], ['sita', 'ABSENT']),
      } as never,
      teacher,
    );
    expect(result).toEqual({ marked: 1, changed: 1 });
    expect(
      env.db.rows.attendanceRecord.find((r) => r.isCurrent && r.studentId === 'sita'),
    ).toMatchObject({
      classId: SECTION_B,
      correctionReason: expect.stringContaining('Moved here from'),
    });
  });

  it('moves a past mark along without needing correction rights', async () => {
    const env = setup();
    await markA(env, '2026-12-01');
    env.placed.find((s) => s.studentId === 'sita')!.classId = SECTION_B;
    const result = await env.service.mark(
      ORG,
      {
        classId: SECTION_B,
        date: '2026-12-01',
        entries: entries(['anil', 'PRESENT'], ['sita', 'ABSENT']),
      } as never,
      teacher,
    );
    expect(result).toEqual({ marked: 1, changed: 1 });
  });

  it('works out the day from period marks', async () => {
    const env = setup();
    await perPeriod(env);
    await env.service.mark(
      ORG,
      {
        classId: SECTION_A,
        date: TODAY,
        period: 1,
        entries: entries(['ravi', 'LATE'], ['sita', 'ABSENT']),
      } as never,
      teacher,
    );
    // Late in the first period: a late day.
    await env.service.mark(
      ORG,
      {
        classId: SECTION_A,
        date: TODAY,
        period: 2,
        entries: entries(['ravi', 'PRESENT'], ['sita', 'ABSENT']),
      } as never,
      teacher,
    );
    const days = env.db.rows.attendanceRecord.filter((r) => r.isCurrent && r.period === 0);
    expect(Object.fromEntries(days.map((r) => [r.studentId, r.status]))).toEqual({
      ravi: 'LATE',
      sita: 'ABSENT',
    });
    const roster = await env.service.roster(ORG, SECTION_A, TODAY, 2, teacher);
    expect(roster.periods).toHaveLength(2);
    expect(roster.students.map((s) => s.status)).toEqual(['PRESENT', 'ABSENT']);
  });
});

describe('bulk marking', () => {
  it('marks unmarked sections and skips the rest with the reason', async () => {
    const env = setup();
    await markA(env);
    env.db.rows.attendanceLeaveRequest = [
      {
        person: 'STUDENT',
        status: 'APPROVED',
        studentId: 'anil',
        fromDate: parseDay(TODAY),
        toDate: parseDay(TODAY),
        halfDay: false,
      },
    ];
    const r = await env.service.bulkMark(
      ORG,
      {
        date: TODAY,
        status: 'PRESENT',
        classIds: [SECTION_A, SECTION_B, SECTION_B, SECTION_2A],
      } as never,
      admin,
    );
    expect(r.marked).toBe(1);
    expect(r.sections.map((s) => [s.classId, s.marked, s.skipped])).toEqual([
      [SECTION_A, 0, 'Already marked'],
      [SECTION_B, 1, undefined],
      [SECTION_2A, 0, undefined],
    ]);
    expect(env.db.rows.attendanceRecord.find((x) => x.studentId === 'anil')!.status).toBe(
      'ON_LEAVE',
    );
    expect(env.audit.log).toHaveBeenLastCalledWith(
      expect.anything(),
      admin,
      expect.objectContaining({
        action: 'bulk mark attendance',
        details: expect.objectContaining({ marked: 1 }),
      }),
    );
  });

  it('skips blocked and locked days, refuses other branches', async () => {
    const env = setup();
    expect(
      (
        await env.service.bulkMark(
          ORG,
          { date: '2026-11-29', status: 'PRESENT', classIds: [SECTION_A] } as never,
          admin,
        )
      ).sections[0].skipped,
    ).toContain('Not a working day');
    expect(
      (
        await env.service.bulkMark(
          ORG,
          { date: '2026-11-20', status: 'PRESENT', classIds: [SECTION_A] } as never,
          admin,
        )
      ).sections[0].skipped,
    ).toBe('The day is locked');
    await expect(
      env.service.bulkMark(
        ORG,
        { date: TODAY, status: 'PRESENT', classIds: [OTHER_SECTION] } as never,
        teacher,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(env.audit.log).not.toHaveBeenCalled();
  });

  it('keeps the mark of someone marked in the section they came from, and works out period days', async () => {
    const env = setup();
    await perPeriod(env);
    await env.service.mark(
      ORG,
      {
        classId: SECTION_A,
        date: TODAY,
        period: 1,
        entries: entries(['ravi', 'PRESENT'], ['sita', 'ABSENT']),
      } as never,
      teacher,
    );
    env.placed.find((s) => s.studentId === 'sita')!.classId = SECTION_B;
    const r = await env.service.bulkMark(
      ORG,
      { date: TODAY, period: 1, status: 'PRESENT', classIds: [SECTION_B] } as never,
      teacher,
    );
    expect(r.marked).toBe(1);
    expect(
      env.db.rows.attendanceRecord.find(
        (x) => x.isCurrent && x.studentId === 'anil' && x.period === 0,
      )!.status,
    ).toBe('PRESENT');
  });
});

describe('a bandh day', () => {
  const branchAdmin = staff(
    ['attendance.record.view', 'attendance.calendar.update', 'attendance.record.unlock'],
    { branchId: BRANCH },
  );
  const planner = staff(['attendance.record.view', 'attendance.calendar.update']);
  const bandh = (date: string, reason?: string) => ({ branchId: BRANCH, date, reason });

  it('marks who has no mark as HOLIDAY and keeps the marks already made', async () => {
    const { service, db } = setup();
    await service.mark(
      ORG,
      {
        classId: SECTION_A,
        date: TODAY,
        entries: [
          { studentId: 'ravi', status: 'PRESENT' },
          { studentId: 'sita', status: 'ABSENT' },
        ],
      } as never,
      teacher,
    );
    expect(await service.markBandhDay(ORG, bandh(TODAY, 'City bandh'), branchAdmin)).toEqual({
      markedHoliday: 1,
    });
    const marks = Object.fromEntries(
      db.rows.attendanceRecord.map((r) => [r.studentId as string, r.status]),
    );
    expect(marks).toEqual({ ravi: 'PRESENT', sita: 'ABSENT', anil: 'HOLIDAY' });
  });

  it('is not for teachers, nor for another branch', async () => {
    const { service } = setup();
    await expect(service.markBandhDay(ORG, bandh(TODAY), teacher)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.markBandhDay(ORG, { ...bandh(TODAY), branchId: OTHER_BRANCH }, branchAdmin),
    ).rejects.toThrow(ForbiddenException);
  });

  it('follows the lock and refuses a future day', async () => {
    const { service, db } = setup();
    const locked = '2026-11-20';
    await expect(service.markBandhDay(ORG, bandh(locked, 'Bandh'), planner)).rejects.toThrow(
      'locked',
    );
    await expect(service.markBandhDay(ORG, bandh(locked), branchAdmin)).rejects.toThrow(
      'Give a reason',
    );
    await expect(service.markBandhDay(ORG, bandh('2026-12-04'), branchAdmin)).rejects.toThrow(
      'future',
    );
    expect(db.rows.attendanceRecord ?? []).toEqual([]);
    expect(await service.markBandhDay(ORG, bandh(locked, 'Bandh'), branchAdmin)).toEqual({
      markedHoliday: 3,
    });
  });
});

describe('history, daily summary and reports', () => {
  it("lists every version of a student's day", async () => {
    const env = setup();
    await markA(env);
    await env.service.mark(
      ORG,
      { classId: SECTION_A, date: TODAY, entries: entries(['sita', 'PRESENT']) } as never,
      teacher,
    );
    const h = await env.service.history(ORG, { studentId: 'sita', date: TODAY } as never, teacher);
    expect(h.student).toEqual({ id: 'sita', fullName: 'Sita', admissionNo: 'A2' });
    expect(h.versions.map((v) => [v.status, v.current])).toEqual(
      expect.arrayContaining([
        ['ABSENT', false],
        ['PRESENT', true],
      ]),
    );
    await expect(
      env.service.history(ORG, { studentId: 'nobody', date: TODAY } as never, teacher),
    ).rejects.toThrow(NotFoundException);
    await expect(
      env.service.history(ORG, { studentId: 'sita', date: TODAY } as never, northTeacher),
    ).rejects.toThrow(NotFoundException);
  });

  it("shows a branch's day", async () => {
    const env = setup();
    await markA(env);
    const s = await env.service.dailySummary(
      ORG,
      { branchId: BRANCH, date: TODAY } as never,
      teacher,
    );
    expect(s).toMatchObject({
      date: TODAY,
      today: TODAY,
      branch: { id: BRANCH, name: 'Main' },
      markingMode: 'DAILY',
      periods: 0,
      workingDay: true,
      reason: null,
      academicYear: { id: YEAR },
    });
    const a = s.sections.find((x) => x.section.id === SECTION_A)!;
    expect(a).toMatchObject({
      students: 2,
      marked: true,
      periodsMarked: 0,
      counts: expect.objectContaining({ PRESENT: 1, ABSENT: 1 }),
    });
    expect(s.sections.find((x) => x.section.id === SECTION_B)).toMatchObject({
      students: 1,
      marked: false,
    });
    expect(s.sections.some((x) => x.section.id === SECTION_2A)).toBe(false);
    const noYear = await env.service.dailySummary(
      ORG,
      { branchId: BRANCH, date: '2026-05-04' } as never,
      teacher,
    );
    expect(noYear.academicYear).toBeNull();
    await expect(
      env.service.dailySummary(ORG, { branchId: BRANCH, date: TODAY } as never, northTeacher),
    ).rejects.toThrow(NotFoundException);
  });

  it("reports a section's students over a range", async () => {
    const env = setup();
    await markA(env, '2026-12-01');
    await markA(env, '2026-12-02', teacher, {
      entries: entries(['ravi', 'PRESENT'], ['sita', 'PRESENT']),
    });
    const r = await env.service.sectionReport(
      ORG,
      { classId: SECTION_A, from: '2026-11-30', to: '2026-12-31' } as never,
      admin,
    );
    // Working days up to today: 30 Nov to 3 Dec (Mon–Thu).
    expect(r).toMatchObject({ threshold: 75, workingDays: 4, markedDays: 2, unmarkedDays: 2 });
    expect(r.students.map((s) => [s.fullName, s.percentage])).toEqual([
      ['Ravi', 100],
      ['Sita', 50],
    ]);
    const future = await env.service.sectionReport(
      ORG,
      { classId: SECTION_A, from: '2027-01-01', to: '2027-01-05' } as never,
      admin,
    );
    expect(future).toMatchObject({ workingDays: 0, markedDays: 0, students: [] });
    await expect(
      env.service.sectionReport(
        ORG,
        { classId: SECTION_A, from: TODAY, to: TODAY } as never,
        teacher,
      ),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      env.service.sectionReport(
        ORG,
        { classId: SECTION_A, from: '2026-12-09', to: TODAY } as never,
        admin,
      ),
    ).rejects.toThrow('"from" must be on or before "to"');
    await expect(
      env.service.sectionReport(
        ORG,
        { classId: SECTION_A, from: '2025-01-01', to: TODAY } as never,
        admin,
      ),
    ).rejects.toThrow('at most about a year');
  });

  it("reports one student's days", async () => {
    const env = setup();
    await markA(env, '2026-12-01');
    await markA(env, '2026-12-01', admin, {
      entries: entries(['sita', 'PRESENT']),
      reason: 'Late register',
    });
    const r = await env.service.studentReport(
      ORG,
      'sita',
      { from: '2026-12-01', to: TODAY } as never,
      teacher,
    );
    expect(r).toMatchObject({ percentage: 100, counts: expect.objectContaining({ PRESENT: 1 }) });
    expect(r.days).toEqual([
      {
        date: '2026-12-01',
        status: 'PRESENT',
        remark: null,
        source: 'MANUAL',
        corrected: true,
        correctionReason: 'Late register',
      },
    ]);
    await expect(
      env.service.studentReport(ORG, 'nobody', { from: TODAY, to: TODAY } as never, teacher),
    ).rejects.toThrow(NotFoundException);
    await expect(
      env.service.studentReport(ORG, 'sita', { from: TODAY, to: TODAY } as never, nobody),
    ).rejects.toThrow(NotFoundException);
  });

  it('keeps the older settings screen working', async () => {
    const env = setup();
    expect(
      await env.service.updateSettings(
        ORG,
        { timeZone: 'Asia/Kolkata', correctionDays: 3 } as never,
        admin,
      ),
    ).toMatchObject({ lockDays: 3 });
  });
});
