/**
 * STAFF ATTENDANCE (ADR-0039): staff check themselves in and out; branch admins see and mark
 * the staff of their branch. Records are versioned like students' (records.ts).
 *
 *   check in / out (today only)        attendance.staff.self at the branch
 *   a branch's staff on a day          attendance.staff.view at the branch
 *   mark / correct staff               attendance.staff.mark at the branch (+ a reason for a past
 *                                      day; a locked day needs attendance.record.unlock)
 *
 * The status of a check-in comes from the branch's staff shift (Late after start + grace, ...).
 * Staff are read through the Identity service (IdentityClient).
 */
import { AcademicClient } from '@app/common/clients/academic.client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, can } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '@app/common/audit/audit.service';
import { assertBranchInUse, findBranch } from '@app/common/academic/places';
import { IdentityClient } from '@app/common/clients/identity.client';
import { atLocalTime, statusFromPunches, timeOf } from './attendance-rules';
import { AttendanceSettingsService } from './attendance-settings.service';
import { CheckInDto, MarkStaffDto, StaffDayQuery } from './dto/staff.dto';
import { saveStaffMark } from './records';
import { daysBefore, parseDay, todayIn } from './working-days';

@Injectable()
export class StaffAttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly staff: IdentityClient,
    private readonly settings: AttendanceSettingsService,
    private readonly academic: AcademicClient,
  ) {}

  /** My record today (and where I can check in). */
  me(actor: CurrentUser) {
    const organizationId = actor.organizationId!;
    return this.prisma.forOrganization(organizationId, async (db) => {
      const settings = await this.settings.effective(db, organizationId, null);
      const today = todayIn(settings.timeZone);
      const branchIds = await this.myBranches(db, actor);
      const branches = (await this.academic.branches(organizationId, branchIds)).map((b) => ({
        id: b.id,
        name: b.name,
      }));
      const record = await db.attendanceStaffRecord.findFirst({
        where: { userId: actor.id, date: parseDay(today)!, isCurrent: true },
      });
      return {
        today,
        branches,
        record: record
          ? {
              branchId: record.branchId,
              status: record.status,
              checkIn: record.checkIn,
              checkOut: record.checkOut,
              remark: record.remark,
              source: record.source,
            }
          : null,
      };
    });
  }

  checkIn(actor: CurrentUser, dto: CheckInDto) {
    const organizationId = actor.organizationId!;
    return this.prisma.forOrganization(organizationId, async (db) => {
      const branchId = await this.pickBranch(db, actor, dto.branchId);
      await assertBranchInUse(this.academic, organizationId, branchId);
      const settings = await this.settings.effective(db, organizationId, branchId);
      const today = todayIn(settings.timeZone);
      const date = parseDay(today)!;
      const current = await db.attendanceStaffRecord.findFirst({
        where: { userId: actor.id, date, isCurrent: true },
      });
      if (current?.checkIn) {
        throw new BadRequestException(
          `You checked in at ${timeOf(current.checkIn, settings.timeZone)} today`,
        );
      }
      const now = new Date();
      const shift = await this.settings.shiftFor(db, branchId, {
        person: 'STAFF',
        userId: actor.id,
      });
      const result = statusFromPunches([now], shift, settings.timeZone)!;
      await saveStaffMark(
        db,
        organizationId,
        actor,
        {
          userId: actor.id,
          branchId,
          date,
          status: result.status,
          remark: result.note,
          source: 'MANUAL',
          checkIn: now,
        },
        'Checked in',
      );
      await this.audit.log(db, actor, {
        action: 'check in',
        entity: 'staff_attendance',
        entityId: actor.id,
        branchId,
        details: { date: today, status: result.status },
      });
      return { status: result.status, checkIn: now, note: result.note };
    });
  }

  checkOut(actor: CurrentUser) {
    const organizationId = actor.organizationId!;
    return this.prisma.forOrganization(organizationId, async (db) => {
      const settings = await this.settings.effective(db, organizationId, null);
      const today = todayIn(settings.timeZone);
      const date = parseDay(today)!;
      const current = await db.attendanceStaffRecord.findFirst({
        where: { userId: actor.id, date, isCurrent: true },
      });
      if (!current?.checkIn) throw new BadRequestException('Check in first');
      assertCan(actor, 'attendance.staff.self', { branchId: current.branchId });
      const now = new Date();
      const shift = await this.settings.shiftFor(db, current.branchId, {
        person: 'STAFF',
        userId: actor.id,
      });
      const result = statusFromPunches([current.checkIn, now], shift, settings.timeZone)!;
      await saveStaffMark(
        db,
        organizationId,
        actor,
        {
          userId: actor.id,
          branchId: current.branchId,
          date,
          status: result.status,
          remark: result.note,
          source: current.source,
          checkOut: now,
        },
        'Checked out',
      );
      await this.audit.log(db, actor, {
        action: 'check out',
        entity: 'staff_attendance',
        entityId: actor.id,
        branchId: current.branchId,
        details: { date: today, status: result.status },
      });
      return { status: result.status, checkIn: current.checkIn, checkOut: now, note: result.note };
    });
  }

  /** The staff of a branch on a day, with their record. */
  day(organizationId: string, query: StaffDayQuery, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const branch = await findBranch(this.academic, organizationId, query.branchId);
      if (!can(actor, 'attendance.staff.view', { branchId: branch.id })) {
        throw new NotFoundException('Branch not found');
      }
      const date = this.parse(query.date);
      const settings = await this.settings.effective(db, organizationId, branch.id);
      const [people, records, working] = await Promise.all([
        this.staff.staffAtBranch(organizationId, branch.id),
        db.attendanceStaffRecord.findMany({
          where: { branchId: branch.id, date, isCurrent: true },
        }),
        this.settings.dayInfo(db, organizationId, branch.id, date),
      ]);
      const today = todayIn(settings.timeZone);
      return {
        date: query.date,
        today,
        branch: { id: branch.id, name: branch.name },
        workingDay: working.working,
        reason: working.reason ?? null,
        locked: query.date < daysBefore(today, settings.lockDays),
        staff: people.map((p) => {
          const r = records.find((x) => x.userId === p.id);
          return {
            userId: p.id,
            name: p.name,
            roles: p.roleNames,
            status: r?.status ?? null,
            checkIn: r?.checkIn ? timeOf(r.checkIn, settings.timeZone) : null,
            checkOut: r?.checkOut ? timeOf(r.checkOut, settings.timeZone) : null,
            remark: r?.remark ?? null,
            source: r?.source ?? null,
            corrected: !!r?.correctedFromId,
          };
        }),
      };
    });
  }

  /** An admin marks or corrects staff of a branch for a day. */
  mark(organizationId: string, dto: MarkStaffDto, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const branch = await findBranch(this.academic, organizationId, dto.branchId);
      const place = { branchId: branch.id };
      assertCan(actor, 'attendance.staff.mark', place);
      await assertBranchInUse(this.academic, organizationId, branch.id);
      const date = this.parse(dto.date);
      const settings = await this.settings.effective(db, organizationId, branch.id);
      const today = todayIn(settings.timeZone);
      if (dto.date > today)
        throw new BadRequestException('Attendance cannot be marked for a future day');
      if (dto.date < daysBefore(today, settings.lockDays)) {
        assertCan(actor, 'attendance.record.unlock', place);
        if (!dto.reason?.trim())
          throw new BadRequestException('Give a reason for changing a locked day');
      }
      const people = await this.staff.staffAtBranch(organizationId, branch.id);
      const unknown = dto.entries.filter((e) => !people.some((p) => p.id === e.userId));
      if (unknown.length) {
        throw new BadRequestException(`${unknown.length} person(s) don't work at this branch`);
      }
      const current = await db.attendanceStaffRecord.findMany({
        where: { userId: { in: dto.entries.map((e) => e.userId) }, date, isCurrent: true },
      });
      const isPast = dto.date < today;
      const changing = dto.entries.some((e) => {
        const r = current.find((c) => c.userId === e.userId);
        return r && (r.status !== e.status || (r.remark ?? '') !== (e.remark ?? ''));
      });
      if (isPast && changing && !dto.reason?.trim()) {
        throw new BadRequestException("Give a reason for changing a past day's attendance");
      }
      let marked = 0;
      let changed = 0;
      for (const e of dto.entries) {
        const result = await saveStaffMark(
          db,
          organizationId,
          actor,
          {
            userId: e.userId,
            branchId: branch.id,
            date,
            status: e.status,
            remark: e.remark ?? null,
            source: 'MANUAL',
            checkIn: e.checkIn ? atLocalTime(dto.date, e.checkIn, settings.timeZone) : undefined,
            checkOut: e.checkOut ? atLocalTime(dto.date, e.checkOut, settings.timeZone) : undefined,
          },
          dto.reason?.trim() || (isPast ? null : 'Changed the same day'),
        );
        if (result === 'added') marked++;
        if (result === 'changed') changed++;
      }
      if (marked + changed > 0) {
        await this.audit.log(db, actor, {
          action: isPast && changing ? 'correct staff attendance' : 'mark staff attendance',
          entity: 'staff_attendance',
          branchId: branch.id,
          details: { date: dto.date, marked, changed, reason: dto.reason },
        });
      }
      return { marked, changed };
    });
  }

  // --- Helpers ---------------------------------------------------------------------------------

  /** Branches where the user may check in: their branch roles with attendance.staff.self. */
  private async myBranches(db: Db, actor: CurrentUser): Promise<string[]> {
    const own = await this.staff.staffBranches(actor.organizationId!, actor.id);
    if (actor.grants.some((g) => !g.branchId && g.permissions.includes('attendance.staff.self'))) {
      const all = await this.academic.branches(actor.organizationId!);
      return all.filter((b) => b.status === 'ACTIVE').map((b) => b.id);
    }
    return own.filter((b) => can(actor, 'attendance.staff.self', { branchId: b }));
  }

  private async pickBranch(db: Db, actor: CurrentUser, branchId?: string): Promise<string> {
    const mine = await this.myBranches(db, actor);
    if (branchId) {
      if (!mine.includes(branchId)) throw new BadRequestException("You don't work at that branch");
      return branchId;
    }
    if (mine.length === 1) return mine[0];
    if (mine.length === 0) throw new BadRequestException('You have no branch to check in at');
    throw new BadRequestException('Choose the branch you are checking in at');
  }

  private parse(value: string): Date {
    const date = parseDay(value);
    if (!date) throw new BadRequestException(`"${value}" is not a date (YYYY-MM-DD)`);
    return date;
  }
}
