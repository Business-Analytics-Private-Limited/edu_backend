/**
 * Unit tests of leave requests (ADR-0039) on an in-memory database: staff asking for their own
 * leave or a student's, the portal, who sees which requests, approving (with "On leave" put on
 * passed working days), rejecting and cancelling. "Today" is Thursday 2026-12-03 in India.
 */
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuditService } from '@app/common/audit/audit.service';
import type { IdentityClient } from '@app/common/clients/identity.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import { academicWorld, SECTION_A, YEAR } from '@app/common/testing/academic-world';
import {
  BRANCH,
  fake,
  fakePrisma,
  ORG,
  OTHER_BRANCH,
  parent,
  staff,
} from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { AttendanceSettingsService } from './attendance-settings.service';
import { LeaveService } from './leave.service';
import { parseDay } from './working-days';

const TODAY = '2026-12-03';
const LEAVE = ['attendance.leave.request', 'attendance.leave.view', 'attendance.leave.approve'];
const teacher = staff(['attendance.leave.request'], {
  branchId: BRANCH,
  id: '0193c000-0000-7000-8000-0000000000a1',
  name: 'Teacher',
});
const approver = staff(LEAVE, {
  branchId: BRANCH,
  id: '0193c000-0000-7000-8000-0000000000a2',
  name: 'Principal',
});
const admin = staff(LEAVE, { id: '0193c000-0000-7000-8000-0000000000a3', name: 'Admin' });
const northApprover = staff(LEAVE, {
  branchId: OTHER_BRANCH,
  id: '0193c000-0000-7000-8000-0000000000a4',
});
const mother = parent(['ravi'], { organizationId: ORG });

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
  students.find.mockImplementation(
    async (_o, id: string) =>
      (id === 'ravi' ? { id: 'ravi', fullName: 'Ravi', branchId: BRANCH } : null) as never,
  );
  students.placementOn.mockImplementation(
    async (_o, _s, date: Date) =>
      (date >= parseDay('2026-12-01')!
        ? { classId: SECTION_A, academicYearId: YEAR, branchId: BRANCH }
        : null) as never,
  );
  const identity = fake<IdentityClient>();
  identity.staffBranches.mockResolvedValue([BRANCH]);
  const events = fake<EventEmitter2>();
  const settings = new AttendanceSettingsService(
    prisma as never,
    audit,
    world.academic,
    world.tenant,
  );
  const leave = new LeaveService(
    prisma as never,
    audit,
    settings,
    students,
    identity,
    events,
    world.academic,
  );
  return { world, db, audit, students, identity, events, leave };
}

const forRavi = (fromDate: string, toDate = fromDate, extra = {}) =>
  ({
    person: 'STUDENT',
    studentId: 'ravi',
    fromDate,
    toDate,
    reason: ' Fever ',
    ...extra,
  }) as never;
const mine = (fromDate: string, toDate = fromDate, extra = {}) =>
  ({ person: 'STAFF', fromDate, toDate, reason: 'Wedding', ...extra }) as never;

describe('asking for leave', () => {
  it("records a student's leave asked by staff or in the portal", async () => {
    const { leave, audit } = setup();
    const r = await leave.create(ORG, forRavi('2026-12-04', '2026-12-05'), teacher);
    expect(r).toMatchObject({
      person: 'STUDENT',
      studentId: 'ravi',
      personName: 'Ravi',
      fromDate: '2026-12-04',
      toDate: '2026-12-05',
      reason: 'Fever',
      status: 'PENDING',
      halfDay: false,
      requestedByName: 'Teacher',
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.anything(),
      teacher,
      expect.objectContaining({ action: 'request leave' }),
    );
    const p = await leave.createForPortal(mother, 'ravi', {
      fromDate: '2026-12-10',
      toDate: '2026-12-10',
      reason: 'Function',
      halfDay: true,
    } as never);
    expect(p).toMatchObject({ halfDay: true, requestedByName: 'Ravi Kumar' });
    await expect(
      leave.createForPortal(mother, 'nobody', {
        fromDate: TODAY,
        toDate: TODAY,
        reason: 'x',
      } as never),
    ).rejects.toThrow(NotFoundException);
  });

  it("refuses a student's leave without a student, out of reach, or overlapping", async () => {
    const { leave } = setup();
    await expect(
      leave.create(
        ORG,
        { person: 'STUDENT', fromDate: TODAY, toDate: TODAY, reason: 'x' } as never,
        teacher,
      ),
    ).rejects.toThrow('Choose the student');
    await expect(
      leave.create(ORG, forRavi(TODAY, TODAY, { studentId: 'nobody' }), teacher),
    ).rejects.toThrow(NotFoundException);
    await expect(leave.create(ORG, forRavi(TODAY), northApprover)).rejects.toThrow(
      ForbiddenException,
    );
    await leave.create(ORG, forRavi('2026-12-04', '2026-12-08'), teacher);
    await expect(leave.create(ORG, forRavi('2026-12-08', '2026-12-09'), teacher)).rejects.toThrow(
      'There is already a pending request from 2026-12-04 to 2026-12-08',
    );
  });

  it('checks the dates', async () => {
    const { leave } = setup();
    await expect(leave.create(ORG, forRavi('2026-12-05', '2026-12-04'), teacher)).rejects.toThrow(
      'Choose valid dates',
    );
    await expect(leave.create(ORG, forRavi('2026-12-xx'), teacher)).rejects.toThrow(
      'Choose valid dates',
    );
    await expect(leave.create(ORG, forRavi('2026-12-04', '2027-04-01'), teacher)).rejects.toThrow(
      'at most 90 days',
    );
    await expect(leave.create(ORG, forRavi('2026-11-01'), teacher)).rejects.toThrow(
      'Leave can be asked at most 7 day(s) back',
    );
  });

  it('refuses leave at a closed branch', async () => {
    const { leave, world } = setup();
    world.branches[0].status = 'INACTIVE';
    await expect(leave.create(ORG, forRavi(TODAY), teacher)).rejects.toThrow(BadRequestException);
  });

  it("records a staff member's own leave at their branch", async () => {
    const { leave, identity } = setup();
    expect(await leave.create(ORG, mine('2026-12-07'), teacher)).toMatchObject({
      person: 'STAFF',
      userId: teacher.id,
      personName: 'Teacher',
      branchId: BRANCH,
    });
    identity.staffBranches.mockResolvedValue([]);
    await expect(leave.create(ORG, mine('2026-12-09'), teacher)).rejects.toThrow(
      'You have no branch to ask leave at',
    );
    identity.staffBranches.mockResolvedValue([BRANCH, OTHER_BRANCH]);
    await expect(leave.create(ORG, mine('2026-12-09'), admin)).rejects.toThrow(
      'Choose your branch',
    );
    expect(
      await leave.create(ORG, mine('2026-12-09', '2026-12-09', { branchId: OTHER_BRANCH }), admin),
    ).toMatchObject({ branchId: OTHER_BRANCH });
    await expect(
      leave.create(ORG, mine('2026-12-10', '2026-12-10', { branchId: OTHER_BRANCH }), teacher),
    ).rejects.toThrow('You have no branch');
  });
});

describe('seeing requests', () => {
  it('shows requests at the branches the user may see, and their own', async () => {
    const { leave, identity } = setup();
    await leave.create(ORG, forRavi('2026-12-04'), teacher);
    identity.staffBranches.mockResolvedValue([OTHER_BRANCH]);
    await leave.create(ORG, mine('2026-12-07'), northApprover);
    const forAdmin = await leave.list(ORG, {} as never, admin);
    expect(forAdmin).toHaveLength(2);
    expect(forAdmin.every((r) => r.canDecide && !r.canCancel)).toBe(true);
    const forApprover = await leave.list(ORG, {} as never, approver);
    expect(forApprover.map((r) => r.personName)).toEqual(['Ravi']);
    const own = await leave.list(ORG, { mine: 'true' } as never, teacher);
    expect(own).toEqual([expect.objectContaining({ canCancel: true, canDecide: false })]);
    expect(await leave.list(ORG, { status: 'APPROVED' } as never, admin)).toEqual([]);
    expect(await leave.list(ORG, { branchId: OTHER_BRANCH } as never, admin)).toHaveLength(1);
    expect(await leave.forStudent(ORG, 'ravi')).toHaveLength(1);
  });
});

describe('deciding', () => {
  it('approves, putting "On leave" on passed working days where absent or unmarked', async () => {
    const { leave, db, events, audit } = setup();
    // Mon 30 Nov .. Fri 4 Dec. Placed from 1 Dec; Present on 2 Dec; Absent on 3 Dec.
    db.rows.attendanceRecord = [
      {
        id: 'r2',
        organizationId: ORG,
        studentId: 'ravi',
        classId: SECTION_A,
        academicYearId: YEAR,
        branchId: BRANCH,
        date: parseDay('2026-12-02'),
        period: 0,
        status: 'PRESENT',
        isCurrent: true,
        remark: null,
        source: 'MANUAL',
        inTime: null,
        outTime: null,
      },
      {
        id: 'r3',
        organizationId: ORG,
        studentId: 'ravi',
        classId: SECTION_A,
        academicYearId: YEAR,
        branchId: BRANCH,
        date: parseDay('2026-12-03'),
        period: 0,
        status: 'ABSENT',
        isCurrent: true,
        remark: null,
        source: 'MANUAL',
        inTime: null,
        outTime: null,
      },
    ];
    const r = await leave.create(ORG, forRavi('2026-11-30', '2026-12-04'), teacher);
    const approved = await leave.approve(ORG, r.id, { note: ' ok ' } as never, approver);
    expect(approved).toMatchObject({
      status: 'APPROVED',
      decidedByName: 'Principal',
      decisionNote: 'ok',
      daysMarked: 2,
    });
    const current = db.rows.attendanceRecord.filter((x) => x.isCurrent);
    expect(
      Object.fromEntries(
        current.map((x) => [(x.date as Date).toISOString().slice(0, 10), x.status]),
      ),
    ).toEqual({ '2026-12-01': 'ON_LEAVE', '2026-12-02': 'PRESENT', '2026-12-03': 'ON_LEAVE' });
    expect(events.emit).toHaveBeenCalledWith('attendance.leave.decided', {
      organizationId: ORG,
      id: r.id,
      status: 'APPROVED',
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.anything(),
      approver,
      expect.objectContaining({
        action: 'approve leave',
        details: expect.objectContaining({ daysMarked: 2 }),
      }),
    );
    await expect(leave.approve(ORG, r.id, {} as never, approver)).rejects.toThrow(
      'This request is already approved',
    );
  });

  it('approves future leave without marking anything', async () => {
    const { leave } = setup();
    const r = await leave.create(ORG, forRavi('2026-12-07'), teacher);
    expect((await leave.approve(ORG, r.id, {} as never, approver)).daysMarked).toBe(0);
  });

  it('puts staff leave on the staff register, keeping a day they came', async () => {
    const { leave, db } = setup();
    db.rows.attendanceStaffRecord = [
      {
        id: 's1',
        organizationId: ORG,
        userId: teacher.id,
        branchId: BRANCH,
        date: parseDay('2026-12-02'),
        status: 'PRESENT',
        isCurrent: true,
        remark: null,
        checkIn: null,
        checkOut: null,
      },
      {
        id: 's2',
        organizationId: ORG,
        userId: teacher.id,
        branchId: BRANCH,
        date: parseDay('2026-12-03'),
        status: 'ABSENT',
        isCurrent: true,
        remark: null,
        checkIn: null,
        checkOut: null,
      },
    ];
    const r = await leave.create(ORG, mine('2026-12-01', '2026-12-03'), teacher);
    expect((await leave.approve(ORG, r.id, {} as never, approver)).daysMarked).toBe(2);
    expect(
      db.rows.attendanceStaffRecord
        .filter((x) => x.isCurrent)
        .map((x) => x.status)
        .sort(),
    ).toEqual(['ON_LEAVE', 'ON_LEAVE', 'PRESENT']);
  });

  it('rejects, and refuses deciding your own, another branch, or missing requests', async () => {
    const { leave, events } = setup();
    const r = await leave.create(ORG, forRavi('2026-12-04'), approver);
    await expect(leave.approve(ORG, r.id, {} as never, approver)).rejects.toThrow(
      'Someone else must decide your own request',
    );
    await expect(leave.reject(ORG, r.id, {} as never, northApprover)).rejects.toThrow(
      NotFoundException,
    );
    await expect(leave.reject(ORG, 'missing', {} as never, admin)).rejects.toThrow(
      NotFoundException,
    );
    expect(await leave.reject(ORG, r.id, { note: 'Exams' } as never, admin)).toMatchObject({
      status: 'REJECTED',
      decisionNote: 'Exams',
    });
    expect(events.emit).toHaveBeenCalledWith(
      'attendance.leave.decided',
      expect.objectContaining({ status: 'REJECTED' }),
    );
    // A rejected request no longer blocks a new one.
    await expect(leave.create(ORG, forRavi('2026-12-04'), teacher)).resolves.toBeTruthy();
  });

  it('lets only the person who asked cancel a pending request', async () => {
    const { leave } = setup();
    const r = await leave.create(ORG, forRavi('2026-12-04'), teacher);
    await expect(leave.cancel(ORG, r.id, admin)).rejects.toThrow(NotFoundException);
    expect(await leave.cancel(ORG, r.id, teacher)).toMatchObject({ status: 'CANCELLED' });
    await expect(leave.cancel(ORG, r.id, teacher)).rejects.toThrow(
      'Only a pending request can be cancelled',
    );
  });
});
