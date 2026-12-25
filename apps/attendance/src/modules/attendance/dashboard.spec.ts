/**
 * Unit tests of the attendance dashboards and what other modules read (ADR-0039, ADR-0040): the
 * widgets per user, the super admin's overview, the portal's attendance, and every controller's
 * routes. "Today" is Thursday 2026-12-03 in India.
 */
import { BadRequestException, ForbiddenException, StreamableFile } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { IdentityClient } from '@app/common/clients/identity.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import { academicWorld, SECTION_A, SECTION_B, YEAR } from '@app/common/testing/academic-world';
import {
  BRANCH,
  fake,
  fakePrisma,
  ORG,
  OTHER_BRANCH,
  OTHER_ORG,
  parent,
  routes,
  staff,
} from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { AlertsService } from './alerts.service';
import { AttendanceImportService } from './attendance-import.service';
import { AttendanceReader } from './attendance-reader.service';
import { AttendanceSettingsService } from './attendance-settings.service';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';
import { DashboardService } from './dashboard.service';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';
import { InternalAttendanceController } from './internal-attendance.controller';
import { LeaveService } from './leave.service';
import { ReportsService } from './reports.service';
import { SetupController } from './setup.controller';
import { StaffAttendanceService } from './staff-attendance.service';
import { StaffLeaveController } from './staff-leave.controller';
import { SuperAdminAttendanceController } from './super-admin-attendance.controller';
import { addDays, parseDay } from './working-days';

const TODAY = '2026-12-03';
const T1 = '0193c000-0000-7000-8000-0000000000b1';
const everything = staff(
  [
    'attendance.record.view',
    'attendance.staff.view',
    'attendance.staff.self',
    'attendance.leave.approve',
    'attendance.report.view',
    'attendance.device.view',
  ],
  { organizationId: ORG },
);
const teacher = staff(['attendance.record.mark'], {
  branchId: BRANCH,
  organizationId: ORG,
  id: T1,
});

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(`${TODAY}T06:00:00Z`),
    doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'],
  });
});
afterAll(() => jest.useRealTimers());

function setup() {
  const world = academicWorld();
  const today = parseDay(TODAY)!;
  const rec = (
    studentId: string,
    classId: string,
    date: Date,
    status: string,
    branchId = BRANCH,
  ) => ({
    organizationId: ORG,
    branchId,
    studentId,
    classId,
    academicYearId: YEAR,
    date,
    period: 0,
    status,
    isCurrent: true,
  });
  const db = memoryDb(
    {
      attendanceRecord: [
        rec('ravi', SECTION_A, today, 'PRESENT'),
        rec('sita', SECTION_A, today, 'ABSENT'),
        rec('sita', SECTION_A, addDays(today, -1), 'ABSENT'),
        rec('ravi', SECTION_A, addDays(today, -1), 'LATE'),
      ],
      attendanceStaffRecord: [
        {
          organizationId: ORG,
          branchId: BRANCH,
          userId: everything.id,
          date: today,
          status: 'PRESENT',
          isCurrent: true,
          checkIn: new Date(),
          checkOut: null,
        },
      ],
      attendanceLeaveRequest: [
        { organizationId: ORG, branchId: BRANCH, status: 'PENDING', requestedBy: T1 },
        { organizationId: ORG, branchId: BRANCH, status: 'PENDING', requestedBy: everything.id },
        { organizationId: ORG, branchId: BRANCH, status: 'APPROVED', requestedBy: T1 },
      ],
      attendanceDevice: [
        { organizationId: ORG, branchId: BRANCH, isActive: true, lastSeenAt: new Date() },
        { organizationId: ORG, branchId: BRANCH, isActive: true, lastSeenAt: null },
        { organizationId: ORG, branchId: OTHER_BRANCH, isActive: false, lastSeenAt: null },
      ],
      attendancePunch: [
        {
          organizationId: ORG,
          branchId: BRANCH,
          state: 'UNMAPPED',
          receivedAt: new Date('2026-12-03T05:00:00Z'),
        },
      ],
      attendanceAlert: [{ organizationId: ORG, createdAt: new Date() }],
    },
    schemaOf('attendance'),
  );
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  const students = fake<StudentsClient>();
  students.countsAtBranches.mockResolvedValue([
    { branchId: BRANCH, classId: SECTION_A, count: 2 },
    { branchId: BRANCH, classId: SECTION_B, count: 1 },
  ] as never);
  const identity = fake<IdentityClient>();
  identity.staffAtBranch.mockImplementation(
    async (_o, b: string) => (b === BRANCH ? [{ id: T1 }, { id: everything.id }] : []) as never,
  );
  const settings = new AttendanceSettingsService(
    prisma as never,
    audit,
    world.academic,
    world.tenant,
  );
  const dashboard = new DashboardService(
    prisma as never,
    world.academic,
    identity,
    students,
    settings,
    world.tenant,
  );
  return { world, db, prisma, dashboard };
}

describe('DashboardService', () => {
  it('gives every widget to a user who may see everything', async () => {
    const { dashboard } = setup();
    const d = await dashboard.forUser(everything);
    expect(d).toMatchObject({
      enabled: true,
      today: TODAY,
      threshold: 75,
      pendingLeave: 1,
      defaulters: 1,
      devices: { total: 2, online: 1, unmappedPunches: 1 },
    });
    const s = (
      d as unknown as {
        students: {
          branches: {
            name: string;
            students: number;
            sections: number;
            sectionsMarked: number;
            percentage: number | null;
          }[];
          total: object;
        };
      }
    ).students;
    expect(
      s.branches.map((b) => [b.name, b.students, b.sections, b.sectionsMarked, b.percentage]),
    ).toEqual([
      ['Main', 3, 2, 1, 50],
      ['North', 0, 0, 0, null],
    ]);
    expect(s.total).toMatchObject({ students: 3, sections: 2, sectionsMarked: 1, percentage: 50 });
    expect((d as unknown as { trend: object[] }).trend).toEqual([
      { date: '2026-12-02', percentage: 50 },
      { date: TODAY, percentage: 50 },
    ]);
    expect((d as unknown as { staff: object[] }).staff).toEqual([
      expect.objectContaining({ name: 'Main', staff: 2, notMarked: 1 }),
      expect.objectContaining({ name: 'North', staff: 0, notMarked: 0 }),
    ]);
    expect((d as unknown as { me: object }).me).toMatchObject({
      status: 'PRESENT',
      checkOut: null,
    });
  });

  it('gives a teacher only their branch, and nothing they may not see', async () => {
    const { dashboard } = setup();
    const d = await dashboard.forUser(teacher);
    expect(d).toMatchObject({
      staff: null,
      me: null,
      pendingLeave: null,
      defaulters: null,
      devices: null,
    });
    expect((d as unknown as { students: { branches: object[] } }).students.branches).toHaveLength(
      1,
    );
    const outsideYear = setup();
    outsideYear.world.years.splice(0, 2);
    expect(
      (
        (await outsideYear.dashboard.forUser(teacher)) as unknown as {
          students: { total: { students: number } };
        }
      ).students.total.students,
    ).toBe(0);
  });

  it('says so when the module is off', async () => {
    const { dashboard } = setup();
    expect(await dashboard.forUser({ ...teacher, enabledModules: [] })).toEqual({ enabled: false });
  });

  it('gives the super admin counts per organization, no names', async () => {
    const { dashboard, world } = setup();
    world.tenant.organizationIds.mockResolvedValue([ORG, OTHER_ORG]);
    world.tenant.organization.mockImplementation(
      async (id: string) =>
        (id === ORG
          ? world.organization
          : { ...world.organization, id: OTHER_ORG, name: 'Another', enabledModules: [] }) as never,
    );
    world.network.get.mockImplementationOnce(async () => ({ [ORG]: 2 }) as never);
    const o = await dashboard.overview();
    expect(o.organizations.map((x) => [x.name, x.enabled, x.branches])).toEqual([
      ['Another', false, 0],
      ['Sri Vidya', true, 2],
    ]);
    expect(o.organizations[1]).toMatchObject({
      today: TODAY,
      studentsMarked: 2,
      sectionsMarked: 1,
      percentage: 50,
      staffPresent: 1,
      devices: 2,
      devicesOnline: 1,
      alertsLast30Days: 1,
      pendingLeave: 2,
    });
    expect(o.totals).toEqual({
      organizations: 2,
      withAttendance: 1,
      studentsMarkedToday: 2,
      devices: 2,
      devicesOnline: 1,
    });
  });
});

describe('AttendanceReader', () => {
  it("gives the portal a student's days, leave and alerts", async () => {
    const { prisma } = setup();
    const leave = fake<LeaveService>();
    leave.forStudent.mockResolvedValue([{ id: 'l' }] as never);
    const alerts = fake<AlertsService>();
    alerts.forStudent.mockResolvedValue([] as never);
    const reader = new AttendanceReader(prisma as never, leave, alerts);
    const r = await reader.forStudent(ORG, 'sita', '2026-12-01', TODAY);
    expect(r).toMatchObject({
      from: '2026-12-01',
      to: TODAY,
      percentage: 0,
      leave: [{ id: 'l' }],
      alerts: [],
    });
    expect(r.days.map((d) => [d.date, d.status])).toEqual([
      [TODAY, 'ABSENT'],
      ['2026-12-02', 'ABSENT'],
    ]);
    await expect(reader.forStudent(ORG, 'sita', TODAY, '2026-12-01')).rejects.toThrow(
      'Choose a valid range',
    );
    await expect(reader.forStudent(ORG, 'sita', 'x', TODAY)).rejects.toThrow(BadRequestException);
    expect(await reader.studentRecordCount(ORG, 'ravi')).toEqual({ records: 2 });
  });
});

describe('controllers', () => {
  const u = everything;
  const body = { x: 1 };

  it('AttendanceController passes each route on, and sends report files', async () => {
    const attendance = fake<AttendanceService>();
    const reports = fake<ReportsService>();
    const dashboard = fake<DashboardService>();
    const c = new AttendanceController(attendance, reports, dashboard);
    await routes(c, dashboard as never, [['dashboardWidgets', [u], 'forUser', [u]]]);
    await routes(c, attendance as never, [
      [
        'roster',
        [ORG, { classId: SECTION_A, date: TODAY, period: 2 }, u],
        'roster',
        [ORG, SECTION_A, TODAY, 2, u],
      ],
      ['mark', [ORG, body, u], 'mark', [ORG, body, u]],
      ['bulkMark', [ORG, body, u], 'bulkMark', [ORG, body, u]],
      ['history', [ORG, body, u], 'history', [ORG, body, u]],
      ['dailySummary', [ORG, body, u], 'dailySummary', [ORG, body, u]],
      ['sectionReport', [ORG, body, u], 'sectionReport', [ORG, body, u]],
      ['studentReport', [ORG, 'ravi', body, u], 'studentReport', [ORG, 'ravi', body, u]],
      ['updateSettings', [ORG, body, u], 'updateSettings', [ORG, body, u]],
    ]);
    const table = {
      title: 'Daily attendance',
      subtitle: 'Main',
      columns: [{ key: 'a', label: 'A' }],
      rows: [{ a: 1 }],
    };
    reports.build.mockResolvedValue(table as never);
    const res = { set: jest.fn() };
    const json = { ...table, total: 1 };
    expect(await c.report(ORG, 'daily', {} as never, u, res as never)).toEqual(json);
    expect(
      await c.report(ORG, 'daily', { format: 'json', page: 2 } as never, u, res as never),
    ).toEqual({ ...json, rows: [], page: 2, pageSize: 100 });
    expect(res.set).not.toHaveBeenCalled();
    expect(
      await c.report(ORG, 'daily', { format: 'csv' } as never, u, res as never),
    ).toBeInstanceOf(StreamableFile);
    expect(res.set).toHaveBeenCalledWith(
      expect.objectContaining({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': "attachment; filename*=UTF-8''daily.csv",
      }),
    );
    await expect(c.report(ORG, 'weekly', {} as never, u, res as never)).rejects.toThrow(
      'Unknown report "weekly"',
    );
  });

  it('SetupController passes each route on', async () => {
    const settings = fake<AttendanceSettingsService>();
    const c = new SetupController(settings);
    const q = { branchId: BRANCH, from: '2026-12-01', to: TODAY };
    await routes(c, settings as never, [
      ['getSettings', [ORG, q, u], 'get', [ORG, BRANCH, u]],
      ['updateSettings', [ORG, body, u], 'update', [ORG, body, u]],
      ['periods', [ORG, q, u], 'periods', [ORG, BRANCH, u]],
      ['createPeriod', [ORG, body, u], 'createPeriod', [ORG, body, u]],
      ['updatePeriod', [ORG, 'p', body, u], 'updatePeriod', [ORG, 'p', body, u]],
      ['deletePeriod', [ORG, 'p', u], 'deletePeriod', [ORG, 'p', u]],
      ['calendar', [ORG, q, u], 'calendarOf', [ORG, BRANCH, '2026-12-01', TODAY, u]],
      ['setWorkingDay', [ORG, body, u], 'setWorkingDay', [ORG, body, u]],
      ['deleteWorkingDay', [ORG, 'w', u], 'deleteWorkingDay', [ORG, 'w', u]],
      ['shifts', [ORG, q, u], 'shifts', [ORG, BRANCH, u]],
      ['createShift', [ORG, body, u], 'createShift', [ORG, body, u]],
      ['updateShift', [ORG, 's', body, u], 'updateShift', [ORG, 's', body, u]],
      ['deleteShift', [ORG, 's', u], 'deleteShift', [ORG, 's', u]],
    ]);
  });

  it('DevicesController passes each route on', async () => {
    const devices = fake<DevicesService>();
    const imports = fake<AttendanceImportService>();
    const alerts = fake<AlertsService>();
    const c = new DevicesController(devices, imports, alerts);
    const q = { branchId: BRANCH };
    await routes(c, devices as never, [
      ['list', [ORG, q, u], 'list', [ORG, BRANCH, u]],
      ['create', [ORG, body, u], 'create', [ORG, body, u]],
      ['update', [ORG, 'd', body, u], 'update', [ORG, 'd', body, u]],
      ['newKey', [ORG, 'd', u], 'newKey', [ORG, 'd', u]],
      ['remove', [ORG, 'd', u], 'delete', [ORG, 'd', u]],
      ['users', [ORG, q, u], 'users', [ORG, BRANCH, u]],
      ['addUser', [ORG, body, u], 'addUser', [ORG, body, u]],
      ['removeUser', [ORG, 'm', u], 'removeUser', [ORG, 'm', u]],
      ['punches', [ORG, q, u], 'punchList', [ORG, q, u]],
    ]);
    await routes(c, imports as never, [
      ['importAttendance', [ORG, body, u], 'run', [ORG, body, u]],
      ['importRuns', [ORG, q, u], 'list', [ORG, q, u]],
      ['importRun', [ORG, 'i', u], 'get', [ORG, 'i', u]],
    ]);
    await routes(c, alerts as never, [
      ['alertList', [ORG, q, u], 'list', [ORG, BRANCH, u]],
      ['runAlerts', [ORG, q, u], 'runNow', [ORG, BRANCH, u]],
    ]);
  });

  it('StaffLeaveController passes each route on', async () => {
    const staffService = fake<StaffAttendanceService>();
    const leave = fake<LeaveService>();
    const c = new StaffLeaveController(staffService, leave);
    await routes(c, staffService as never, [
      ['me', [u], 'me', [u]],
      ['checkIn', [body, u], 'checkIn', [u, body]],
      ['checkOut', [u], 'checkOut', [u]],
      ['day', [ORG, body, u], 'day', [ORG, body, u]],
      ['markStaff', [ORG, body, u], 'mark', [ORG, body, u]],
    ]);
    await routes(c, leave as never, [
      ['listLeave', [ORG, body, u], 'list', [ORG, body, u]],
      ['requestLeave', [ORG, body, u], 'create', [ORG, body, u]],
      ['approve', [ORG, 'l', body, u], 'approve', [ORG, 'l', body, u]],
      ['reject', [ORG, 'l', body, u], 'reject', [ORG, 'l', body, u]],
      ['cancel', [ORG, 'l', u], 'cancel', [ORG, 'l', u]],
    ]);
  });

  it('InternalAttendanceController serves other services, and leave only to the linked portal login', async () => {
    const reader = fake<AttendanceReader>();
    const leave = fake<LeaveService>();
    const c = new InternalAttendanceController(reader, leave);
    await routes(c, reader as never, [
      ['studentUsage', [ORG, 'ravi'], 'studentRecordCount', [ORG, 'ravi']],
      [
        'forStudent',
        [ORG, 'ravi', { from: '2026-12-01', to: TODAY }],
        'forStudent',
        [ORG, 'ravi', '2026-12-01', TODAY],
      ],
    ]);
    const mother = parent(['ravi'], { organizationId: ORG });
    await routes(c, leave as never, [
      ['requestLeave', [ORG, 'ravi', body, mother], 'createForPortal', [mother, 'ravi', body]],
    ]);
    expect(() => c.requestLeave(ORG, 'sita', body as never, mother)).toThrow(ForbiddenException);
    expect(() => c.requestLeave(OTHER_ORG, 'ravi', body as never, mother)).toThrow(
      ForbiddenException,
    );
    expect(() => c.requestLeave(ORG, 'ravi', body as never, undefined)).toThrow(ForbiddenException);
  });

  it('SuperAdminAttendanceController gives the overview', async () => {
    const dashboard = fake<DashboardService>();
    await routes(new SuperAdminAttendanceController(dashboard), dashboard as never, [
      ['overview', [], 'overview', []],
    ]);
  });
});
