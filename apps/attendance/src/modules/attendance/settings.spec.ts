/**
 * Unit tests of the attendance setup (ADR-0039) on an in-memory database: the rules in force at
 * a branch, working days, shifts, settings screens, periods, working-day exceptions, and the
 * plain date helpers and record writing shared by the module.
 */
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import { academicWorld, SECTION_A, SECTION_B } from '@app/common/testing/academic-world';
import { BRANCH, fake, fakePrisma, ORG, OTHER_BRANCH, staff } from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { AttendanceSettingsService } from './attendance-settings.service';
import { currentRecords, onApprovedLeave, recomputeDays, saveMark, saveStaffMark } from './records';
import {
  addDays,
  daysBefore,
  eachDay,
  isoDay,
  isTimeZone,
  parseDay,
  todayIn,
} from './working-days';

const SETUP = [
  'attendance.policy.view',
  'attendance.policy.update',
  'attendance.calendar.view',
  'attendance.calendar.update',
];
const admin = staff(SETUP);
const mainAdmin = staff(SETUP, { branchId: BRANCH });
const marker = staff(['attendance.record.mark'], { branchId: BRANCH });
const nobody = staff([]);
const MISSING = '0193c000-0000-7000-8000-00000000dead';
const d = (s: string) => parseDay(s)!;

function setup(changes: Parameters<typeof academicWorld>[0] = {}) {
  const world = academicWorld(changes);
  const db = memoryDb({}, schemaOf('attendance'));
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  const settings = new AttendanceSettingsService(
    prisma as never,
    audit,
    world.academic,
    world.tenant,
  );
  return { world, db, audit, settings, inDb: <T>(fn: (db: never) => T) => fn(db as never) };
}

describe('working days helpers', () => {
  it('reads and writes calendar dates', () => {
    expect(parseDay('2026-02-30')).toBeNull();
    expect(parseDay('2026-2-3')).toBeNull();
    expect(isoDay(d('2026-12-03'))).toBe('2026-12-03');
    expect(daysBefore('2026-03-01', 1)).toBe('2026-02-28');
    expect(isoDay(addDays(d('2026-12-31'), 1))).toBe('2027-01-01');
    expect(eachDay(d('2026-12-30'), d('2027-01-01')).map(isoDay)).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
    ]);
    expect(isTimeZone('Asia/Kolkata')).toBe(true);
    expect(isTimeZone('Mars/Base')).toBe(false);
    expect(todayIn('Asia/Kolkata')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('records', () => {
  const by = { id: 'u1', name: 'Asha' };
  const mark = {
    studentId: 's1',
    classId: SECTION_A,
    academicYearId: 'y',
    branchId: BRANCH,
    date: d('2026-12-03'),
    period: 0,
    status: 'PRESENT' as const,
    source: 'MANUAL' as const,
  };

  it('adds, keeps the same, and corrects with a new version', async () => {
    const db = memoryDb({}, schemaOf('attendance'));
    expect(await saveMark(db as never, ORG, by, mark, null, null)).toBe('added');
    let current = (await currentRecords(db as never, ['s1'], mark.date, 0)).get('s1')!;
    expect(await saveMark(db as never, ORG, by, mark, current, null)).toBe('same');
    expect(await saveMark(db as never, ORG, by, { ...mark, inTime: null }, current, null)).toBe(
      'same',
    );
    expect(
      await saveMark(
        db as never,
        ORG,
        by,
        { ...mark, status: 'LATE', inTime: new Date('2026-12-03T04:00:00Z') },
        current,
        'Came late',
      ),
    ).toBe('changed');
    current = (await currentRecords(db as never, ['s1'], mark.date, 0)).get('s1')!;
    expect(current).toMatchObject({
      status: 'LATE',
      correctionReason: 'Came late',
      markedByName: 'Asha',
    });
    expect(db.rows.attendanceRecord).toHaveLength(2);
    expect(db.rows.attendanceRecord[0].isCurrent).toBe(false);
    // A later change keeps the in-time it doesn't mention.
    await saveMark(
      db as never,
      ORG,
      by,
      { ...mark, status: 'PRESENT', remark: 'ok' },
      current,
      null,
    );
    expect((await currentRecords(db as never, ['s1'], mark.date, 0)).get('s1')!.inTime).toEqual(
      new Date('2026-12-03T04:00:00Z'),
    );
  });

  it('works out the day from the periods', async () => {
    const db = memoryDb({}, schemaOf('attendance'));
    const base = { classId: SECTION_A, academicYearId: 'y', branchId: BRANCH, date: mark.date };
    await saveMark(db as never, ORG, by, { ...mark, period: 1, status: 'PRESENT' }, null, null);
    await saveMark(db as never, ORG, by, { ...mark, period: 2, status: 'ABSENT' }, null, null);
    expect(await recomputeDays(db as never, ORG, by, base, ['s1', 's2'])).toBe(1);
    expect((await currentRecords(db as never, ['s1'], mark.date, 0)).get('s1')!.status).toBe(
      'PRESENT',
    );
    // Nothing changed: nothing saved.
    expect(await recomputeDays(db as never, ORG, by, base, ['s1'])).toBe(0);
    await saveMark(db as never, ORG, by, { ...mark, period: 3, status: 'ABSENT' }, null, null);
    expect(await recomputeDays(db as never, ORG, by, base, ['s1'])).toBe(1);
    expect((await currentRecords(db as never, ['s1'], mark.date, 0)).get('s1')!).toMatchObject({
      status: 'HALF_DAY',
      correctionReason: 'Worked out from the periods',
    });
  });

  it('finds approved leave covering a day', async () => {
    const db = memoryDb({
      attendanceLeaveRequest: [
        {
          person: 'STUDENT',
          status: 'APPROVED',
          studentId: 's1',
          fromDate: d('2026-12-01'),
          toDate: d('2026-12-04'),
          halfDay: false,
        },
        {
          person: 'STUDENT',
          status: 'PENDING',
          studentId: 's2',
          fromDate: d('2026-12-01'),
          toDate: d('2026-12-04'),
          halfDay: false,
        },
      ],
    });
    const leave = await onApprovedLeave(db as never, ['s1', 's2'], d('2026-12-03'));
    expect([...leave.keys()]).toEqual(['s1']);
  });

  it("saves a staff member's day", async () => {
    const db = memoryDb({}, schemaOf('attendance'));
    const day = {
      userId: 'u9',
      branchId: BRANCH,
      date: d('2026-12-03'),
      status: 'PRESENT' as const,
      source: 'MANUAL' as const,
      checkIn: new Date('2026-12-03T03:30:00Z'),
    };
    expect(await saveStaffMark(db as never, ORG, by, day, null)).toBe('added');
    expect(await saveStaffMark(db as never, ORG, by, { ...day, checkIn: undefined }, null)).toBe(
      'same',
    );
    expect(
      await saveStaffMark(
        db as never,
        ORG,
        by,
        { ...day, checkOut: new Date('2026-12-03T11:00:00Z') },
        'Out',
      ),
    ).toBe('changed');
    const current = db.rows.attendanceStaffRecord.find((r) => r.isCurrent)!;
    expect(current).toMatchObject({ correctionReason: 'Out', checkIn: day.checkIn });
  });
});

describe('AttendanceSettingsService: rules in force', () => {
  it('uses defaults, then the organization, then the branch', async () => {
    const { settings, db, inDb } = setup();
    const at = (branchId: string | null) => inDb((x) => settings.effective(x, ORG, branchId));
    expect(await at(BRANCH)).toEqual({
      markingMode: 'DAILY',
      weeklyOffDays: [0],
      lockDays: 7,
      threshold: 75,
      alertChannels: ['APP'],
      mergeRule: 'MANUAL_WINS',
      timeZone: 'Asia/Kolkata',
      duplicateWindowMinutes: 5,
      allowBiometricOnHoliday: false,
    });
    db.rows.attendanceSettings = [
      {
        id: 'o',
        organizationId: ORG,
        branchId: null,
        markingMode: 'PERIOD',
        lockDays: 3,
        threshold: null,
        mergeRule: null,
        alertChannels: ['SMS'],
        weeklyOffDays: [],
      },
      {
        id: 'b',
        organizationId: ORG,
        branchId: BRANCH,
        markingMode: null,
        lockDays: 1,
        threshold: 80,
        mergeRule: 'BIOMETRIC_WINS',
        alertChannels: ['EMAIL'],
        weeklyOffDays: [0, 6],
      },
    ];
    expect(await at(BRANCH)).toMatchObject({
      markingMode: 'PERIOD',
      lockDays: 1,
      threshold: 80,
      mergeRule: 'BIOMETRIC_WINS',
      alertChannels: ['EMAIL'],
      weeklyOffDays: [0, 6],
    });
    expect(await at(OTHER_BRANCH)).toMatchObject({
      markingMode: 'PERIOD',
      lockDays: 3,
      threshold: 75,
      alertChannels: ['SMS'],
      weeklyOffDays: [0],
    });
    expect(await at(null)).toMatchObject({ lockDays: 3 });
  });

  it('decides working days: exception, then holiday, then weekly off', async () => {
    const { settings, world, db, inDb } = setup();
    world.holidays.push({
      id: 'h',
      organizationId: ORG,
      name: 'Diwali',
      startsOn: d('2026-11-09'),
      endsOn: d('2026-11-10'),
      branchId: null,
    } as never);
    db.rows.attendanceWorkingDay = [
      {
        id: 'x',
        organizationId: ORG,
        branchId: BRANCH,
        date: d('2026-11-10'),
        working: true,
        note: 'Make-up day',
      },
      {
        id: 'y',
        organizationId: ORG,
        branchId: BRANCH,
        date: d('2026-11-11'),
        working: false,
        note: 'Sports day',
      },
    ];
    const cal = await inDb((x) =>
      settings.calendar(x, ORG, BRANCH, d('2026-11-08'), d('2026-11-12')),
    );
    expect(Object.fromEntries(cal)).toEqual({
      '2026-11-08': { working: false, reason: 'Sunday (weekly off)' },
      '2026-11-09': { working: false, reason: 'Holiday: Diwali' },
      '2026-11-10': { working: true },
      '2026-11-11': { working: false, reason: 'Sports day' },
      '2026-11-12': { working: true },
    });
    expect(
      await inDb((x) => settings.workingDays(x, ORG, BRANCH, d('2026-11-08'), d('2026-11-12'))),
    ).toEqual(['2026-11-10', '2026-11-12']);
    expect(await inDb((x) => settings.dayInfo(x, ORG, BRANCH, d('2026-11-09')))).toEqual({
      working: false,
      reason: 'Holiday: Diwali',
    });
  });

  it('finds the shift of a section or a person, or the default', async () => {
    const { settings, db, inDb } = setup();
    db.rows.attendanceShift = [
      {
        id: 'day',
        branchId: BRANCH,
        appliesTo: 'STUDENT',
        isDefault: true,
        classIds: [],
        userIds: [],
      },
      {
        id: 'early',
        branchId: BRANCH,
        appliesTo: 'STUDENT',
        isDefault: false,
        classIds: [SECTION_B],
        userIds: [],
      },
      {
        id: 'night',
        branchId: BRANCH,
        appliesTo: 'STAFF',
        isDefault: false,
        classIds: [],
        userIds: ['u1'],
      },
    ];
    const shift = (who: object) => inDb((x) => settings.shiftFor(x, BRANCH, who as never));
    expect(await shift({ person: 'STUDENT', classId: SECTION_B })).toMatchObject({ id: 'early' });
    expect(await shift({ person: 'STUDENT', classId: SECTION_A })).toMatchObject({ id: 'day' });
    expect(await shift({ person: 'STUDENT' })).toMatchObject({ id: 'day' });
    expect(await shift({ person: 'STAFF', userId: 'u1' })).toMatchObject({ id: 'night' });
    expect(await shift({ person: 'STAFF', userId: 'u2' })).toBeNull();
    expect(await shift({ person: 'STAFF' })).toBeNull();
  });
});

describe('AttendanceSettingsService: settings screens', () => {
  it("shows a place's own values and what is in force", async () => {
    const { settings } = setup();
    const org = await settings.get(ORG, undefined, marker);
    expect(org).toMatchObject({
      branchId: null,
      own: { markingMode: null, weeklyOffDays: null, alertChannels: null },
      effective: { lockDays: 7 },
    });
    expect(org.today).toMatch(/^\d{4}-/);
    await settings.update(
      ORG,
      {
        branchId: BRANCH,
        weeklyOffDays: [0, 6, 6],
        alertChannels: ['APP', 'SMS'],
        lockDays: 2,
      } as never,
      mainAdmin,
    );
    const branch = await settings.get(ORG, BRANCH, mainAdmin);
    expect(branch.own).toMatchObject({
      weeklyOffDays: [0, 6],
      alertChannels: ['APP', 'SMS'],
      lockDays: 2,
    });
    await expect(settings.get(ORG, BRANCH, nobody)).rejects.toThrow(NotFoundException);
    await expect(settings.get(ORG, undefined, nobody)).rejects.toThrow(NotFoundException);
    await expect(settings.get(ORG, MISSING, admin)).rejects.toThrow(NotFoundException);
  });

  it('checks settings before saving', () => {
    const { settings } = setup();
    expect(() => settings.update(ORG, { lockDays: 1 } as never, mainAdmin)).toThrow(
      ForbiddenException,
    );
    expect(() =>
      settings.update(ORG, { branchId: BRANCH, timeZone: 'Asia/Kolkata' } as never, admin),
    ).toThrow('The time zone is set for the whole organization');
    expect(() => settings.update(ORG, { weeklyOffDays: [0] } as never, admin)).toThrow(
      'Academic → Calendar',
    );
    expect(() => settings.update(ORG, { timeZone: 'Mars/Base' } as never, admin)).toThrow(
      BadRequestException,
    );
  });

  it("saves the organization's settings and its time zone, then updates them", async () => {
    const { settings, world, audit, db } = setup();
    const after = await settings.update(
      ORG,
      { markingMode: 'PERIOD', threshold: 80, timeZone: 'Asia/Dubai' } as never,
      admin,
    );
    expect(after).toMatchObject({ markingMode: 'PERIOD', threshold: 80 });
    expect(world.tenant.updateSettings).toHaveBeenCalledWith(
      ORG,
      { timeZone: 'Asia/Dubai' },
      admin,
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.anything(),
      admin,
      expect.objectContaining({
        entity: 'attendance_settings',
        details: expect.objectContaining({
          timeZone: { before: 'Asia/Kolkata', after: 'Asia/Dubai' },
        }),
      }),
    );
    await settings.update(ORG, { threshold: 60 } as never, admin);
    expect(db.rows.attendanceSettings).toHaveLength(1);
    expect(db.rows.attendanceSettings[0]).toMatchObject({ markingMode: 'PERIOD', threshold: 60 });
    await expect(
      settings.update(ORG, { branchId: MISSING, lockDays: 1 } as never, admin),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('AttendanceSettingsService: periods', () => {
  const period = { branchId: BRANCH, number: 1, name: 'First', startsAt: '09:00', endsAt: '09:45' };

  it('adds, lists, renames and deletes periods', async () => {
    const { settings, audit, db } = setup();
    const p1 = await settings.createPeriod(ORG, period as never, mainAdmin);
    await settings.createPeriod(
      ORG,
      { ...period, number: 2, name: 'Second', startsAt: '09:45', endsAt: '10:30' } as never,
      mainAdmin,
    );
    expect((await settings.periods(ORG, BRANCH, marker)).map((p) => p.name)).toEqual([
      'First',
      'Second',
    ]);
    expect(audit.log).toHaveBeenCalledWith(
      expect.anything(),
      mainAdmin,
      expect.objectContaining({ action: 'create', entity: 'attendance_period' }),
    );
    expect(
      await settings.updatePeriod(
        ORG,
        p1.id,
        { number: 1, name: 'Assembly', startsAt: '08:50', endsAt: '09:45' } as never,
        mainAdmin,
      ),
    ).toMatchObject({ name: 'Assembly' });
    await expect(
      settings.updatePeriod(
        ORG,
        p1.id,
        { number: 2, name: 'X', startsAt: '08:50', endsAt: '09:45' } as never,
        mainAdmin,
      ),
    ).rejects.toThrow('Period 2 already exists at this branch');
    db.rows.attendanceRecord = [{ branchId: BRANCH, period: 1 }];
    await expect(settings.deletePeriod(ORG, p1.id, mainAdmin)).rejects.toThrow(
      'has attendance on record',
    );
    db.rows.attendanceRecord = [];
    expect(await settings.deletePeriod(ORG, p1.id, mainAdmin)).toEqual({ deleted: true });
  });

  it('refuses wrong times, a taken number, another branch and missing periods', async () => {
    const { settings } = setup();
    expect(() =>
      settings.createPeriod(ORG, { ...period, endsAt: '09:00' } as never, mainAdmin),
    ).toThrow('The end time must be after the start time');
    expect(() =>
      settings.updatePeriod(ORG, 'p', { ...period, endsAt: '08:00' } as never, mainAdmin),
    ).toThrow(BadRequestException);
    await settings.createPeriod(ORG, period as never, mainAdmin);
    await expect(settings.createPeriod(ORG, period as never, mainAdmin)).rejects.toThrow(
      'Period 1 already exists',
    );
    await expect(
      settings.createPeriod(ORG, { ...period, branchId: OTHER_BRANCH } as never, mainAdmin),
    ).rejects.toThrow(ForbiddenException);
    await expect(settings.periods(ORG, BRANCH, nobody)).rejects.toThrow(NotFoundException);
    await expect(settings.updatePeriod(ORG, MISSING, period as never, admin)).rejects.toThrow(
      'Period not found',
    );
    await expect(settings.deletePeriod(ORG, MISSING, admin)).rejects.toThrow('Period not found');
  });

  it('refuses new periods at a closed branch', async () => {
    const { settings, world } = setup();
    world.branches[0].status = 'INACTIVE';
    await expect(settings.createPeriod(ORG, period as never, admin)).rejects.toThrow(
      BadRequestException,
    );
  });
});

describe('AttendanceSettingsService: working-day exceptions', () => {
  it('shows a range with its exceptions, sets and removes them', async () => {
    const { settings, audit } = setup();
    const set = await settings.setWorkingDay(
      ORG,
      { branchId: BRANCH, date: '2026-12-06', working: true, note: 'Make-up' } as never,
      mainAdmin,
    );
    expect(set).toMatchObject({ date: '2026-12-06', working: true, note: 'Make-up' });
    await settings.setWorkingDay(
      ORG,
      { branchId: BRANCH, date: '2026-12-06', working: false, note: 'Rain' } as never,
      mainAdmin,
    );
    expect(audit.log).toHaveBeenLastCalledWith(
      expect.anything(),
      mainAdmin,
      expect.objectContaining({ action: 'update' }),
    );
    const cal = await settings.calendarOf(ORG, BRANCH, '2026-12-05', '2026-12-07', marker);
    expect(cal.days).toEqual([
      { date: '2026-12-05', working: true, reason: null },
      { date: '2026-12-06', working: false, reason: 'Rain' },
      { date: '2026-12-07', working: true, reason: null },
    ]);
    expect(cal.exceptions).toEqual([
      { id: set.id, date: '2026-12-06', working: false, note: 'Rain' },
    ]);
    expect(await settings.deleteWorkingDay(ORG, set.id, mainAdmin)).toEqual({ deleted: true });
    await expect(settings.deleteWorkingDay(ORG, set.id, mainAdmin)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('refuses bad ranges and dates, and other branches', async () => {
    const { settings } = setup();
    expect(() => settings.calendarOf(ORG, BRANCH, '2026-12-09', '2026-12-01', admin)).toThrow(
      'Choose a valid range',
    );
    expect(() => settings.calendarOf(ORG, BRANCH, 'x', '2026-12-01', admin)).toThrow(
      'Choose a valid range',
    );
    expect(() => settings.calendarOf(ORG, BRANCH, '2026-01-01', '2026-12-01', admin)).toThrow(
      'three months',
    );
    expect(() =>
      settings.setWorkingDay(
        ORG,
        { branchId: BRANCH, date: '2026-13-01', working: true } as never,
        admin,
      ),
    ).toThrow('"2026-13-01" is not a date');
    await expect(
      settings.setWorkingDay(
        ORG,
        { branchId: OTHER_BRANCH, date: '2026-12-01', working: true } as never,
        mainAdmin,
      ),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      settings.calendarOf(ORG, OTHER_BRANCH, '2026-12-01', '2026-12-02', marker),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('AttendanceSettingsService: shifts', () => {
  const shift = {
    branchId: BRANCH,
    name: 'Morning',
    appliesTo: 'STUDENT',
    startsAt: '08:00',
    endsAt: '13:00',
    graceMinutes: 10,
    halfDayAfterMinutes: 60,
    earlyLeaveMinutes: 15,
    minFullDayMinutes: 240,
    isDefault: true,
    classIds: [SECTION_A, SECTION_A],
  };

  it('adds, lists, changes and deletes shifts; one default per kind', async () => {
    const { settings, db } = setup();
    const morning = await settings.createShift(ORG, shift as never, mainAdmin);
    expect(morning).toMatchObject({ classIds: [SECTION_A], userIds: [], isDefault: true });
    const evening = await settings.createShift(
      ORG,
      { ...shift, name: 'Evening', classIds: [SECTION_B] } as never,
      mainAdmin,
    );
    expect(db.rows.attendanceShift.find((s) => s.id === morning.id)!.isDefault).toBe(false);
    expect((await settings.shifts(ORG, BRANCH, marker)).map((s) => s.name)).toEqual([
      'Evening',
      'Morning',
    ]);
    // Staff shifts keep user ids only.
    const staffShift = await settings.createShift(
      ORG,
      {
        ...shift,
        name: 'Office',
        appliesTo: 'STAFF',
        classIds: [SECTION_A],
        userIds: ['u1'],
      } as never,
      mainAdmin,
    );
    expect(staffShift).toMatchObject({ classIds: [], userIds: ['u1'] });
    const changed = await settings.updateShift(
      ORG,
      morning.id,
      { ...shift, name: 'Morning 2', isDefault: true, classIds: [] } as never,
      mainAdmin,
    );
    expect(changed).toMatchObject({ name: 'Morning 2', isDefault: true });
    expect(db.rows.attendanceShift.find((s) => s.id === evening.id)!.isDefault).toBe(false);
    await settings.updateShift(ORG, morning.id, { ...shift, isDefault: false } as never, mainAdmin);
    expect(await settings.deleteShift(ORG, morning.id, mainAdmin)).toEqual({ deleted: true });
  });

  it('refuses clashing names, sections elsewhere, people on two shifts and missing shifts', async () => {
    const { settings } = setup();
    expect(() => settings.createShift(ORG, { ...shift, endsAt: '07:00' } as never, admin)).toThrow(
      BadRequestException,
    );
    expect(() =>
      settings.updateShift(ORG, 'x', { ...shift, endsAt: '07:00' } as never, admin),
    ).toThrow(BadRequestException);
    const morning = await settings.createShift(ORG, shift as never, admin);
    await expect(settings.createShift(ORG, shift as never, admin)).rejects.toThrow(
      'A shift named "Morning" already exists here',
    );
    await expect(
      settings.createShift(ORG, { ...shift, name: 'X', classIds: [MISSING] } as never, admin),
    ).rejects.toThrow('Some sections are not at this branch');
    await expect(
      settings.createShift(ORG, { ...shift, name: 'X' } as never, admin),
    ).rejects.toThrow('already on the shift "Morning"');
    await settings.createShift(
      ORG,
      { ...shift, name: 'Office', appliesTo: 'STAFF', userIds: ['u1'] } as never,
      admin,
    );
    await expect(
      settings.createShift(
        ORG,
        { ...shift, name: 'Office 2', appliesTo: 'STAFF', userIds: ['u1'] } as never,
        admin,
      ),
    ).rejects.toThrow('already on the shift "Office"');
    await expect(
      settings.updateShift(ORG, morning.id, { ...shift, name: 'Office' } as never, admin),
    ).rejects.toThrow('already exists here');
    await expect(settings.updateShift(ORG, MISSING, shift as never, admin)).rejects.toThrow(
      'Shift not found',
    );
    await expect(settings.deleteShift(ORG, MISSING, admin)).rejects.toThrow('Shift not found');
    await expect(
      settings.deleteShift(ORG, morning.id, staff(SETUP, { branchId: OTHER_BRANCH })),
    ).rejects.toThrow(ForbiddenException);
    await expect(settings.shifts(ORG, BRANCH, nobody)).rejects.toThrow(NotFoundException);
  });
});
