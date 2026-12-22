/**
 * Unit tests of staff attendance and low-attendance alerts (ADR-0039) on an in-memory database:
 * checking in and out, a branch's staff on a day, marking staff, and alerts (who gets one, once
 * a month per channel, what is shown, the hourly job). "Today" is Thursday 2026-12-03 in India,
 * at 11:30.
 */
import { BadRequestException, ForbiddenException, Logger, NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuditService } from '@app/common/audit/audit.service';
import type { IdentityClient } from '@app/common/clients/identity.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import { academicWorld, SECTION_A, YEAR } from '@app/common/testing/academic-world';
import { BRANCH, fake, fakePrisma, ORG, OTHER_BRANCH, staff } from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { AlertSender } from './alert-sender';
import { AlertsService, mask } from './alerts.service';
import { AttendanceSettingsService } from './attendance-settings.service';
import { StaffAttendanceService } from './staff-attendance.service';
import { addDays, parseDay } from './working-days';

const TODAY = '2026-12-03';
const me = staff(['attendance.staff.self'], { branchId: BRANCH, organizationId: ORG });
const everywhereMe = staff(['attendance.staff.self'], { organizationId: ORG });
const head = staff(['attendance.staff.view', 'attendance.staff.mark'], { branchId: BRANCH });
const admin = staff([
  'attendance.staff.view',
  'attendance.staff.mark',
  'attendance.record.unlock',
  'attendance.alert.update',
  'attendance.alert.view',
]);
const mainAlerts = staff(['attendance.alert.update', 'attendance.alert.view'], {
  branchId: BRANCH,
});
const T1 = '0193c000-0000-7000-8000-0000000000b1';
const T2 = '0193c000-0000-7000-8000-0000000000b2';

beforeAll(() => {
  // The sender and the hourly job write to the server log; keep the test output clean.
  jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  jest.useFakeTimers({
    now: new Date(`${TODAY}T06:00:00Z`),
    doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
  });
});
afterAll(() => jest.useRealTimers());

function setup() {
  const world = academicWorld();
  const db = memoryDb({}, schemaOf('attendance'));
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  const identity = fake<IdentityClient>();
  identity.staffBranches.mockResolvedValue([BRANCH]);
  identity.staffAtBranch.mockResolvedValue([
    { id: T1, name: 'Lakshmi', roleNames: ['Teacher'] },
    { id: T2, name: 'Ramesh', roleNames: ['Clerk'] },
  ] as never);
  const settings = new AttendanceSettingsService(
    prisma as never,
    audit,
    world.academic,
    world.tenant,
  );
  const service = new StaffAttendanceService(
    prisma as never,
    audit,
    identity,
    settings,
    world.academic,
  );
  return { world, db, audit, identity, settings, service };
}

describe('checking in and out', () => {
  it('checks in once, then out, at the only branch', async () => {
    const { service, db, audit } = setup();
    expect(await service.me(me)).toMatchObject({
      today: TODAY,
      branches: [{ id: BRANCH, name: 'Main' }],
      record: null,
    });
    const inResult = await service.checkIn(me, {} as never);
    expect(inResult).toMatchObject({ status: 'PRESENT', note: null });
    expect(audit.log).toHaveBeenCalledWith(
      expect.anything(),
      me,
      expect.objectContaining({ action: 'check in' }),
    );
    await expect(service.checkIn(me, {} as never)).rejects.toThrow('You checked in at 11:30 today');
    jest.setSystemTime(new Date(`${TODAY}T11:00:00Z`));
    const out = await service.checkOut(me);
    expect(out).toMatchObject({ status: 'PRESENT', checkIn: inResult.checkIn });
    expect((await service.me(me)).record).toMatchObject({
      branchId: BRANCH,
      status: 'PRESENT',
      source: 'MANUAL',
    });
    expect(db.rows.attendanceStaffRecord.filter((r) => r.isCurrent)).toHaveLength(1);
    jest.setSystemTime(new Date(`${TODAY}T06:00:00Z`));
  });

  it('uses the staff shift: late after the start and grace', async () => {
    const { service, db } = setup();
    db.rows.attendanceShift = [
      {
        id: 's',
        branchId: BRANCH,
        appliesTo: 'STAFF',
        isDefault: true,
        classIds: [],
        userIds: [],
        startsAt: '11:00',
        endsAt: '17:00',
        graceMinutes: 10,
        halfDayAfterMinutes: 120,
        earlyLeaveMinutes: 15,
        minFullDayMinutes: 0,
      },
    ];
    expect((await service.checkIn(me, {} as never)).status).toBe('LATE');
  });

  it('needs a branch to check in at', async () => {
    const { service, identity, world } = setup();
    await expect(service.checkOut(me)).rejects.toThrow('Check in first');
    await expect(service.checkIn(me, { branchId: OTHER_BRANCH } as never)).rejects.toThrow(
      "You don't work at that branch",
    );
    identity.staffBranches.mockResolvedValue([]);
    await expect(service.checkIn(me, {} as never)).rejects.toThrow(
      'You have no branch to check in at',
    );
    // Organization-wide: every active branch, so the branch must be chosen.
    expect((await service.me(everywhereMe)).branches).toHaveLength(2);
    await expect(service.checkIn(everywhereMe, {} as never)).rejects.toThrow(
      'Choose the branch you are checking in at',
    );
    expect(await service.checkIn(everywhereMe, { branchId: OTHER_BRANCH } as never)).toMatchObject({
      status: 'PRESENT',
    });
    world.branches[0].status = 'INACTIVE';
    identity.staffBranches.mockResolvedValue([BRANCH]);
    await expect(service.checkIn(me, {} as never)).rejects.toThrow(BadRequestException);
  });

  it('refuses checking out where the user may no longer check in', async () => {
    const { service } = setup();
    await service.checkIn(everywhereMe, { branchId: OTHER_BRANCH } as never);
    await expect(
      service.checkOut({
        ...everywhereMe,
        grants: [{ branchId: BRANCH, permissions: ['attendance.staff.self'] }],
      } as never),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe("a branch's staff", () => {
  it('lists staff with their records on a day', async () => {
    const { service } = setup();
    await service.mark(
      ORG,
      {
        branchId: BRANCH,
        date: TODAY,
        entries: [{ userId: T1, status: 'PRESENT', checkIn: '09:05', checkOut: '16:00' }],
      } as never,
      head,
    );
    const day = await service.day(ORG, { branchId: BRANCH, date: TODAY } as never, head);
    expect(day).toMatchObject({
      date: TODAY,
      today: TODAY,
      branch: { id: BRANCH, name: 'Main' },
      workingDay: true,
      reason: null,
      locked: false,
    });
    expect(day.staff).toEqual([
      {
        userId: T1,
        name: 'Lakshmi',
        roles: ['Teacher'],
        status: 'PRESENT',
        checkIn: '09:05',
        checkOut: '16:00',
        remark: null,
        source: 'MANUAL',
        corrected: false,
      },
      {
        userId: T2,
        name: 'Ramesh',
        roles: ['Clerk'],
        status: null,
        checkIn: null,
        checkOut: null,
        remark: null,
        source: null,
        corrected: false,
      },
    ]);
    await expect(service.day(ORG, { branchId: BRANCH, date: TODAY } as never, me)).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      service.day(ORG, { branchId: BRANCH, date: 'today' } as never, head),
    ).rejects.toThrow('"today" is not a date');
    expect(
      (await service.day(ORG, { branchId: BRANCH, date: '2026-11-01' } as never, head)).locked,
    ).toBe(true);
  });

  it('marks staff and corrects past days with a reason', async () => {
    const { service, audit } = setup();
    const mark = (date: string, status: string, extra = {}, who = head) =>
      service.mark(
        ORG,
        { branchId: BRANCH, date, entries: [{ userId: T1, status }], ...extra } as never,
        who,
      );
    expect(await mark(TODAY, 'PRESENT')).toEqual({ marked: 1, changed: 0 });
    expect(await mark(TODAY, 'PRESENT')).toEqual({ marked: 0, changed: 0 });
    expect(await mark(TODAY, 'LATE')).toEqual({ marked: 0, changed: 1 });
    await mark('2026-12-01', 'PRESENT');
    await expect(mark('2026-12-01', 'ABSENT')).rejects.toThrow(
      "Give a reason for changing a past day's attendance",
    );
    expect(await mark('2026-12-01', 'ABSENT', { reason: 'Was away' })).toEqual({
      marked: 0,
      changed: 1,
    });
    expect(audit.log).toHaveBeenLastCalledWith(
      expect.anything(),
      head,
      expect.objectContaining({ action: 'correct staff attendance' }),
    );
  });

  it('refuses future days, locked days, strangers and other branches', async () => {
    const { service } = setup();
    const mark = (date: string, extra = {}, who = head) =>
      service.mark(
        ORG,
        { branchId: BRANCH, date, entries: [{ userId: T1, status: 'PRESENT' }], ...extra } as never,
        who,
      );
    await expect(mark('2026-12-04')).rejects.toThrow('future day');
    await expect(mark('2026-11-01')).rejects.toThrow(ForbiddenException);
    await expect(mark('2026-11-01', {}, admin)).rejects.toThrow(
      'Give a reason for changing a locked day',
    );
    expect(await mark('2026-11-02', { reason: 'Found the register' }, admin)).toEqual({
      marked: 1,
      changed: 0,
    });
    await expect(
      service.mark(
        ORG,
        { branchId: BRANCH, date: TODAY, entries: [{ userId: 'x', status: 'PRESENT' }] } as never,
        head,
      ),
    ).rejects.toThrow("1 person(s) don't work at this branch");
    await expect(
      service.mark(ORG, { branchId: OTHER_BRANCH, date: TODAY, entries: [] } as never, head),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('AlertSender', () => {
  it('sends in the app, logs SMS and email, fails without a recipient', async () => {
    const sender = new AlertSender();
    expect(await sender.send('APP', null, 'm')).toBe('SENT');
    expect(await sender.send('SMS', null, 'm')).toBe('FAILED');
    expect(await sender.send('EMAIL', 'a@b.in', 'm')).toBe('LOGGED');
  });

  it('masks phone numbers and emails', () => {
    expect(mask('9876543210')).toBe('98******10');
    expect(mask('a.parent@mail.com')).toBe('a.******@mail.com');
    expect(mask('123')).toBe('****');
  });
});

describe('AlertsService', () => {
  function alerts(env = setup()) {
    const students = fake<StudentsClient>();
    students.activeAt.mockImplementation(
      async (_o, branches: string[] | null) =>
        (branches?.[0] === BRANCH
          ? [
              { id: 'ravi', fullName: 'Ravi' },
              { id: 'sita', fullName: 'Sita' },
              { id: 'anil', fullName: 'Anil' },
            ]
          : []) as never,
    );
    students.contactsOf.mockResolvedValue(
      new Map([['ravi', { phone: '9876543210', email: 'p@mail.com' }]]) as never,
    );
    const events = fake<EventEmitter2>();
    const config = fake<ConfigService>();
    const service = new AlertsService(
      fakePrisma(env.db as never) as never,
      env.audit,
      env.settings,
      students,
      new AlertSender(),
      events,
      config,
      env.world.tenant,
      env.world.academic,
    );
    // Ravi: 2 of 6 days (33 %). Sita: 6 of 6. Anil: absent twice only (too few days).
    const day = (n: number) => addDays(parseDay(TODAY)!, -n);
    const rec = (studentId: string, n: number, status: string) => ({
      studentId,
      date: day(n),
      period: 0,
      status,
      isCurrent: true,
      classId: SECTION_A,
      academicYearId: YEAR,
      branchId: BRANCH,
      organizationId: ORG,
    });
    env.db.rows.attendanceRecord = [
      ...[1, 2, 3, 4].map((n) => rec('ravi', n, 'ABSENT')),
      ...[5, 6].map((n) => rec('ravi', n, 'PRESENT')),
      ...[1, 2, 3, 4, 5, 6].map((n) => rec('sita', n, 'PRESENT')),
      ...[1, 2].map((n) => rec('anil', n, 'ABSENT')),
    ];
    return { ...env, students, events, config, service };
  }

  it('alerts students under the threshold once a month per channel', async () => {
    const env = alerts();
    await env.settings.update(
      ORG,
      { alertChannels: ['APP', 'SMS', 'EMAIL'] } as never,
      staff(['attendance.policy.update']),
    );
    expect(await env.service.runNow(ORG, undefined, admin)).toEqual({ alerts: 3 });
    expect(
      env.db.rows.attendanceAlert.map((a) => [a.studentId, a.channel, a.status, a.recipient]),
    ).toEqual([
      ['ravi', 'APP', 'SENT', null],
      ['ravi', 'SMS', 'LOGGED', '9876543210'],
      ['ravi', 'EMAIL', 'LOGGED', 'p@mail.com'],
    ]);
    expect(env.db.rows.attendanceAlert[0].message).toContain(
      "Ravi's attendance over the last 30 days is 33.3%",
    );
    expect(env.events.emit).toHaveBeenCalledWith('attendance.low', {
      organizationId: ORG,
      studentId: 'ravi',
      percentage: 33.3,
    });
    expect(env.audit.log).toHaveBeenCalledWith(
      expect.anything(),
      admin,
      expect.objectContaining({ action: 'send alerts', details: { alerts: 3, students: 1 } }),
    );
    env.audit.log.mockClear();
    expect(await env.service.runNow(ORG, BRANCH, mainAlerts)).toEqual({ alerts: 0 });
    expect(env.audit.log).not.toHaveBeenCalled();
  });

  it('lists alerts masked, and the portal sees app alerts', async () => {
    const env = alerts();
    await env.settings.update(
      ORG,
      { alertChannels: ['APP', 'SMS'] } as never,
      staff(['attendance.policy.update']),
    );
    await env.service.runNow(ORG, BRANCH, mainAlerts);
    const list = await env.service.list(ORG, undefined, mainAlerts);
    expect(list.map((a) => [a.channel, a.month, a.recipient])).toEqual(
      expect.arrayContaining([
        ['APP', '2026-12', null],
        ['SMS', '2026-12', '98******10'],
      ]),
    );
    expect(await env.service.list(ORG, OTHER_BRANCH, admin)).toEqual([]);
    expect(
      await env.service.list(
        ORG,
        undefined,
        staff(['attendance.alert.view'], { branchId: OTHER_BRANCH }),
      ),
    ).toEqual([]);
    const portal = await env.service.forStudent(ORG, 'ravi');
    expect(portal).toEqual([
      expect.objectContaining({ month: '2026-12', percentage: 33.3, threshold: 75 }),
    ]);
  });

  it('refuses users who may not send alerts there', () => {
    const env = alerts();
    expect(() => env.service.runNow(ORG, undefined, mainAlerts)).toThrow(ForbiddenException);
    expect(() => env.service.runNow(ORG, OTHER_BRANCH, mainAlerts)).toThrow(ForbiddenException);
  });

  it('reaches only active branches in the user’s reach', async () => {
    const env = alerts();
    env.world.branches[0].status = 'INACTIVE';
    expect(await env.service.runNow(ORG, undefined, admin)).toEqual({ alerts: 0 });
  });

  it('runs every hour when switched on, for each organization with the module', async () => {
    const env = alerts();
    env.config.get.mockReturnValue('off');
    env.service.onModuleInit();
    env.service.onModuleDestroy();
    env.config.get.mockReturnValue('on');
    env.world.tenant.organizationIds.mockResolvedValue([ORG]);
    env.service.onModuleInit();
    await jest.advanceTimersByTimeAsync(60 * 60_000);
    expect(env.db.rows.attendanceAlert).toHaveLength(1);
    expect(env.audit.log).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ name: 'Attendance alerts (every hour)' }),
      expect.anything(),
    );
    // A failure is logged, and the next hour runs again.
    env.world.tenant.organizationIds.mockRejectedValueOnce(new Error('tenant down'));
    await jest.advanceTimersByTimeAsync(60 * 60_000);
    env.service.onModuleDestroy();
  });
});
