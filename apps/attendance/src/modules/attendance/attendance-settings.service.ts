/**
 * ATTENDANCE SETUP (ADR-0039): the rules of an organization and of each branch, the bell
 * schedule (periods), working-day exceptions and shifts. Also answers "is this a working day?"
 * for the rest of the module.
 *
 * Settings: one row for the organization (branchId empty) and optional rows for branches. A
 * branch's empty field takes the organization's value; the organization's empty field takes the
 * default below. So a new organization works without any settings.
 *
 * Who may change what:
 *   organization settings, time zone                 attendance.policy.update for the whole organization
 *   a branch's settings                              attendance.policy.update at the branch
 *   periods, working days, shifts of a branch        attendance.calendar.update at the branch
 * Anyone with attendance.policy.view / calendar.view (or marking rights) may read them.
 */
import { TenantClient } from '@app/common/clients/tenant.client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  AttendanceAlertChannel,
  AttendanceMarkingMode,
  AttendanceMergeRule,
  AttendancePerson,
} from '@eduplatform/prisma-attendance';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, can, canSomewhere } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AcademicClient } from '@app/common/clients/academic.client';
import { AuditService } from '@app/common/audit/audit.service';
import { assertBranchInUse, findBranch } from '@app/common/academic/places';
import { minutesOf, ShiftRule } from './attendance-rules';
import {
  CreatePeriodDto,
  CreateShiftDto,
  PeriodDto,
  ShiftDto,
  UpdateAttendanceSettingsDto,
  WorkingDayDto,
} from './dto/setup.dto';
import { eachDay, isoDay, isTimeZone, parseDay, todayIn, WEEKDAYS } from './working-days';

/** The rules in force at a place, with every value filled in. */
export interface EffectiveSettings {
  markingMode: AttendanceMarkingMode;
  weeklyOffDays: number[];
  lockDays: number;
  threshold: number;
  alertChannels: AttendanceAlertChannel[];
  mergeRule: AttendanceMergeRule;
  timeZone: string;
  duplicateWindowMinutes: number;
  allowBiometricOnHoliday: boolean;
}

export const DEFAULTS = {
  markingMode: 'DAILY' as AttendanceMarkingMode,
  lockDays: 7,
  threshold: 75,
  alertChannels: ['APP'] as AttendanceAlertChannel[],
  mergeRule: 'MANUAL_WINS' as AttendanceMergeRule,
  duplicateWindowMinutes: 5,
  allowBiometricOnHoliday: false,
};

export interface DayInfo {
  working: boolean;
  reason?: string;
  allowBiometric?: boolean;
}

@Injectable()
export class AttendanceSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly academic: AcademicClient,
    private readonly tenant: TenantClient,
  ) {}

  // --- Reading the rules (used everywhere in the module) ---------------------------------------

  /** The rules at a branch (or the organization's when branchId is null). */
  async effective(db: Db, organizationId: string, branchId: string | null) {
    const [organization, rows, academicOff] = await Promise.all([
      this.tenant.organization(organizationId),
      db.attendanceSettings.findMany({
        where: { organizationId, OR: [{ branchId: null }, ...(branchId ? [{ branchId }] : [])] },
      }),
      this.academic.weeklyOffDays(organizationId),
    ]);
    const org = rows.find((r) => r.branchId === null);
    const branch = branchId ? rows.find((r) => r.branchId === branchId) : undefined;
    const pick = <
      K extends
        | 'markingMode'
        | 'lockDays'
        | 'threshold'
        | 'mergeRule'
        | 'duplicateWindowMinutes'
        | 'allowBiometricOnHoliday',
    >(
      key: K,
    ) =>
      (branch as Record<string, unknown> | undefined)?.[key] ??
      (org as Record<string, unknown> | undefined)?.[key] ??
      DEFAULTS[key];
    const channels = branch?.alertChannels.length
      ? branch.alertChannels
      : org?.alertChannels.length
        ? org.alertChannels
        : DEFAULTS.alertChannels;
    const settings: EffectiveSettings = {
      markingMode: pick('markingMode') as AttendanceMarkingMode,
      weeklyOffDays: branch?.weeklyOffDays.length ? branch.weeklyOffDays : academicOff,
      lockDays: pick('lockDays') as number,
      threshold: pick('threshold') as number,
      alertChannels: channels,
      mergeRule: pick('mergeRule') as AttendanceMergeRule,
      timeZone: organization.timeZone,
      duplicateWindowMinutes: pick('duplicateWindowMinutes') as number,
      allowBiometricOnHoliday: pick('allowBiometricOnHoliday') as boolean,
    };
    return settings;
  }

  /**
   * Is a day a working day at a branch? In this order: the branch's exception for the day (an
   * extra working day or a day without attendance), then holidays (Academic), then weekly off days.
   */
  async dayInfo(db: Db, organizationId: string, branchId: string, date: Date): Promise<DayInfo> {
    const map = await this.calendar(db, organizationId, branchId, date, date);
    return map.get(isoDay(date))!;
  }

  /** dayInfo for every day of a range, by "YYYY-MM-DD". */
  async calendar(db: Db, organizationId: string, branchId: string, from: Date, to: Date) {
    const [settings, holidays, exceptions] = await Promise.all([
      this.effective(db, organizationId, branchId),
      this.academic.holidays(organizationId, branchId, from, to),
      db.attendanceWorkingDay.findMany({
        where: { organizationId, branchId, date: { gte: from, lte: to } },
      }),
    ]);
    const result = new Map<string, DayInfo>();
    for (const d of eachDay(from, to)) {
      const key = isoDay(d);
      const exception = exceptions.find((e) => isoDay(e.date) === key);
      const holiday = holidays.find((h) => h.startsOn <= d && h.endsOn >= d);
      let info: DayInfo = { working: true };
      if (exception) {
        const allowBio = Boolean((exception as { allowBiometric?: boolean }).allowBiometric);
        info = exception.working
          ? { working: true }
          : {
              working: false,
              reason: exception.note,
              ...(allowBio ? { allowBiometric: true } : {}),
            };
      } else if (holiday) {
        info = { working: false, reason: `Holiday: ${holiday.name}` };
      } else if (settings.weeklyOffDays.includes(d.getUTCDay())) {
        info = { working: false, reason: `${WEEKDAYS[d.getUTCDay()]} (weekly off)` };
      }
      result.set(key, info);
    }
    return result;
  }

  /** The working days of a range ("YYYY-MM-DD"). */
  async workingDays(db: Db, organizationId: string, branchId: string, from: Date, to: Date) {
    const map = await this.calendar(db, organizationId, branchId, from, to);
    return [...map.entries()].filter(([, info]) => info.working).map(([day]) => day);
  }

  /** The shift that applies to a section's students or to a staff member, or null. */
  async shiftFor(
    db: Db,
    branchId: string,
    who: { person: AttendancePerson; classId?: string | null; userId?: string | null },
  ): Promise<ShiftRule | null> {
    const shifts = await db.attendanceShift.findMany({
      where: { branchId, appliesTo: who.person },
    });
    const assigned = shifts.find((s) =>
      who.person === 'STUDENT'
        ? !!who.classId && s.classIds.includes(who.classId)
        : !!who.userId && s.userIds.includes(who.userId),
    );
    return assigned ?? shifts.find((s) => s.isDefault) ?? null;
  }

  // --- Settings screens --------------------------------------------------------------------------

  /** The organization's settings, or a branch's own values and what is in force there. */
  get(organizationId: string, branchId: string | undefined, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const place = { branchId: branchId ?? null };
      if (branchId) await findBranch(this.academic, organizationId, branchId);
      this.assertCanRead(actor, place);
      const own = await db.attendanceSettings.findFirst({
        where: { organizationId, branchId: branchId ?? null },
      });
      const effective = await this.effective(db, organizationId, branchId ?? null);
      return {
        branchId: branchId ?? null,
        today: todayIn(effective.timeZone),
        own: {
          markingMode: own?.markingMode ?? null,
          weeklyOffDays: own?.weeklyOffDays.length ? own.weeklyOffDays : null,
          lockDays: own?.lockDays ?? null,
          threshold: own?.threshold ?? null,
          alertChannels: own?.alertChannels.length ? own.alertChannels : null,
          mergeRule: own?.mergeRule ?? null,
          duplicateWindowMinutes:
            (own as { duplicateWindowMinutes?: number | null } | null)?.duplicateWindowMinutes ??
            null,
          allowBiometricOnHoliday:
            (own as { allowBiometricOnHoliday?: boolean | null } | null)?.allowBiometricOnHoliday ??
            null,
        },
        effective,
      };
    });
  }

  update(organizationId: string, dto: UpdateAttendanceSettingsDto, actor: CurrentUser) {
    const place = { branchId: dto.branchId ?? null };
    assertCan(actor, 'attendance.policy.update', place);
    if (dto.branchId && dto.timeZone) {
      throw new BadRequestException('The time zone is set for the whole organization');
    }
    if (!dto.branchId && dto.weeklyOffDays !== undefined) {
      throw new BadRequestException(
        "The organization's weekly off days are set in Academic → Calendar; set them here for a branch",
      );
    }
    if (dto.timeZone && !isTimeZone(dto.timeZone)) {
      throw new BadRequestException(`Unknown time zone "${dto.timeZone}" (e.g. Asia/Kolkata)`);
    }
    return this.prisma.forOrganization(organizationId, async (db) => {
      if (dto.branchId) await findBranch(this.academic, organizationId, dto.branchId);
      const before = await db.attendanceSettings.findFirst({
        where: { organizationId, branchId: dto.branchId ?? null },
      });
      const data = {
        markingMode: dto.markingMode,
        weeklyOffDays:
          dto.weeklyOffDays === undefined ? undefined : [...new Set(dto.weeklyOffDays ?? [])],
        lockDays: dto.lockDays,
        threshold: dto.threshold,
        alertChannels:
          dto.alertChannels === undefined ? undefined : [...new Set(dto.alertChannels ?? [])],
        mergeRule: dto.mergeRule,
        duplicateWindowMinutes: dto.duplicateWindowMinutes,
        allowBiometricOnHoliday: dto.allowBiometricOnHoliday,
      };
      const after = before
        ? await db.attendanceSettings.update({ where: { id: before.id }, data })
        : await db.attendanceSettings.create({
            data: {
              organizationId,
              branchId: dto.branchId ?? null,
              ...data,
              weeklyOffDays: data.weeklyOffDays ?? [],
              alertChannels: data.alertChannels ?? [],
            },
          });
      let timeZone: { before: string; after: string } | undefined;
      if (dto.timeZone) {
        const organization = await this.tenant.organization(organizationId);
        await this.tenant.updateSettings(organizationId, { timeZone: dto.timeZone }, actor);
        timeZone = { before: organization.timeZone, after: dto.timeZone };
      }
      await this.audit.log(db, actor, {
        action: 'update',
        entity: 'attendance_settings',
        entityId: after.id,
        branchId: dto.branchId ?? null,
        details: { changes: JSON.parse(JSON.stringify(data)), timeZone },
      });
      return this.effective(db, organizationId, dto.branchId ?? null);
    });
  }

  // --- Periods (bell schedule) -------------------------------------------------------------------

  periods(organizationId: string, branchId: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      await findBranch(this.academic, organizationId, branchId);
      this.assertCanRead(actor, { branchId });
      return this.periodsOf(db, branchId);
    });
  }

  /** A branch's periods, in order (no permission check: for the module's own use). */
  periodsOf(db: Db, branchId: string) {
    return db.attendancePeriod.findMany({
      where: { branchId },
      orderBy: { number: 'asc' },
    });
  }

  createPeriod(organizationId: string, dto: CreatePeriodDto, actor: CurrentUser) {
    this.checkTimes(dto.startsAt, dto.endsAt);
    return this.prisma.forOrganization(organizationId, async (db) => {
      await findBranch(this.academic, organizationId, dto.branchId);
      assertCan(actor, 'attendance.calendar.update', { branchId: dto.branchId });
      await assertBranchInUse(this.academic, organizationId, dto.branchId);
      if (
        await db.attendancePeriod.findFirst({
          where: { branchId: dto.branchId, number: dto.number },
        })
      ) {
        throw new BadRequestException(`Period ${dto.number} already exists at this branch`);
      }
      const period = await db.attendancePeriod.create({ data: { organizationId, ...dto } });
      await this.audit.log(db, actor, {
        action: 'create',
        entity: 'attendance_period',
        entityId: period.id,
        branchId: dto.branchId,
        details: { ...dto },
      });
      return period;
    });
  }

  updatePeriod(organizationId: string, id: string, dto: PeriodDto, actor: CurrentUser) {
    this.checkTimes(dto.startsAt, dto.endsAt);
    return this.prisma.forOrganization(organizationId, async (db) => {
      const period = await db.attendancePeriod.findFirst({ where: { id, organizationId } });
      if (!period) throw new NotFoundException('Period not found');
      assertCan(actor, 'attendance.calendar.update', { branchId: period.branchId });
      const clash = await db.attendancePeriod.findFirst({
        where: { branchId: period.branchId, number: dto.number, id: { not: id } },
      });
      if (clash)
        throw new BadRequestException(`Period ${dto.number} already exists at this branch`);
      const after = await db.attendancePeriod.update({ where: { id }, data: dto });
      await this.audit.log(db, actor, {
        action: 'update',
        entity: 'attendance_period',
        entityId: id,
        branchId: period.branchId,
        details: { before: { number: period.number, name: period.name }, after: { ...dto } },
      });
      return after;
    });
  }

  deletePeriod(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const period = await db.attendancePeriod.findFirst({ where: { id, organizationId } });
      if (!period) throw new NotFoundException('Period not found');
      assertCan(actor, 'attendance.calendar.update', { branchId: period.branchId });
      const used = await db.attendanceRecord.count({
        where: { branchId: period.branchId, period: period.number },
      });
      if (used > 0) {
        throw new BadRequestException(
          `Period ${period.number} has attendance on record; rename it instead`,
        );
      }
      await db.attendancePeriod.delete({ where: { id } });
      await this.audit.log(db, actor, {
        action: 'delete',
        entity: 'attendance_period',
        entityId: id,
        branchId: period.branchId,
        details: { number: period.number, name: period.name },
      });
      return { deleted: true };
    });
  }

  // --- Working-day exceptions --------------------------------------------------------------------

  /** A branch's calendar for a range: every day with working / not and why, and the exceptions. */
  calendarOf(
    organizationId: string,
    branchId: string,
    from: string,
    to: string,
    actor: CurrentUser,
  ) {
    const start = parseDay(from);
    const end = parseDay(to);
    if (!start || !end || start > end) throw new BadRequestException('Choose a valid range');
    if ((end.getTime() - start.getTime()) / 86_400_000 > 100) {
      throw new BadRequestException('Choose at most about three months');
    }
    return this.prisma.forOrganization(organizationId, async (db) => {
      await findBranch(this.academic, organizationId, branchId);
      this.assertCanRead(actor, { branchId });
      const [map, exceptions] = await Promise.all([
        this.calendar(db, organizationId, branchId, start, end),
        db.attendanceWorkingDay.findMany({
          where: { organizationId, branchId, date: { gte: start, lte: end } },
          orderBy: { date: 'asc' },
        }),
      ]);
      return {
        days: [...map.entries()].map(([date, info]) => ({
          date,
          working: info.working,
          reason: info.reason ?? null,
        })),
        exceptions: exceptions.map((e) => ({
          id: e.id,
          date: isoDay(e.date),
          working: e.working,
          note: e.note,
        })),
      };
    });
  }

  setWorkingDay(organizationId: string, dto: WorkingDayDto, actor: CurrentUser) {
    const date = parseDay(dto.date);
    if (!date) throw new BadRequestException(`"${dto.date}" is not a date`);
    return this.prisma.forOrganization(organizationId, async (db) => {
      await findBranch(this.academic, organizationId, dto.branchId);
      assertCan(actor, 'attendance.calendar.update', { branchId: dto.branchId });
      const existing = await db.attendanceWorkingDay.findFirst({
        where: { branchId: dto.branchId, date },
      });
      const day = existing
        ? await db.attendanceWorkingDay.update({
            where: { id: existing.id },
            data: {
              working: dto.working,
              note: dto.note,
              ...(dto.allowBiometric !== undefined ? { allowBiometric: dto.allowBiometric } : {}),
            } as never,
          })
        : await db.attendanceWorkingDay.create({
            data: {
              organizationId,
              branchId: dto.branchId,
              date,
              working: dto.working,
              note: dto.note,
              allowBiometric: dto.allowBiometric ?? false,
            } as never,
          });
      await this.audit.log(db, actor, {
        action: existing ? 'update' : 'create',
        entity: 'attendance_working_day',
        entityId: day.id,
        branchId: dto.branchId,
        details: { date: dto.date, working: dto.working, note: dto.note },
      });
      return { id: day.id, date: dto.date, working: day.working, note: day.note };
    });
  }

  deleteWorkingDay(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const day = await db.attendanceWorkingDay.findFirst({ where: { id, organizationId } });
      if (!day) throw new NotFoundException('Working-day exception not found');
      assertCan(actor, 'attendance.calendar.update', { branchId: day.branchId });
      await db.attendanceWorkingDay.delete({ where: { id } });
      await this.audit.log(db, actor, {
        action: 'delete',
        entity: 'attendance_working_day',
        entityId: id,
        branchId: day.branchId,
        details: { date: isoDay(day.date), working: day.working, note: day.note },
      });
      return { deleted: true };
    });
  }

  // --- Shifts --------------------------------------------------------------------------------------

  shifts(organizationId: string, branchId: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      await findBranch(this.academic, organizationId, branchId);
      this.assertCanRead(actor, { branchId });
      return db.attendanceShift.findMany({
        where: { branchId },
        orderBy: [{ appliesTo: 'asc' }, { name: 'asc' }],
      });
    });
  }

  createShift(organizationId: string, dto: CreateShiftDto, actor: CurrentUser) {
    this.checkTimes(dto.startsAt, dto.endsAt);
    return this.prisma.forOrganization(organizationId, async (db) => {
      await findBranch(this.academic, organizationId, dto.branchId);
      assertCan(actor, 'attendance.calendar.update', { branchId: dto.branchId });
      await assertBranchInUse(this.academic, organizationId, dto.branchId);
      await this.checkShiftName(db, dto.branchId, dto.name, null);
      const assigned = await this.checkAssignments(db, organizationId, dto.branchId, dto, null);
      if (dto.isDefault) await this.clearDefault(db, dto.branchId, dto.appliesTo);
      const { branchId, ...rest } = dto;
      const shift = await db.attendanceShift.create({
        data: { organizationId, branchId, ...rest, ...assigned },
      });
      await this.audit.log(db, actor, {
        action: 'create',
        entity: 'attendance_shift',
        entityId: shift.id,
        branchId,
        details: { ...dto },
      });
      return shift;
    });
  }

  updateShift(organizationId: string, id: string, dto: ShiftDto, actor: CurrentUser) {
    this.checkTimes(dto.startsAt, dto.endsAt);
    return this.prisma.forOrganization(organizationId, async (db) => {
      const shift = await db.attendanceShift.findFirst({ where: { id, organizationId } });
      if (!shift) throw new NotFoundException('Shift not found');
      assertCan(actor, 'attendance.calendar.update', { branchId: shift.branchId });
      await this.checkShiftName(db, shift.branchId, dto.name, id);
      const assigned = await this.checkAssignments(db, organizationId, shift.branchId, dto, id);
      if (dto.isDefault) await this.clearDefault(db, shift.branchId, dto.appliesTo);
      const after = await db.attendanceShift.update({
        where: { id },
        data: { ...dto, ...assigned },
      });
      await this.audit.log(db, actor, {
        action: 'update',
        entity: 'attendance_shift',
        entityId: id,
        branchId: shift.branchId,
        details: { before: { name: shift.name, startsAt: shift.startsAt }, after: { ...dto } },
      });
      return after;
    });
  }

  deleteShift(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const shift = await db.attendanceShift.findFirst({ where: { id, organizationId } });
      if (!shift) throw new NotFoundException('Shift not found');
      assertCan(actor, 'attendance.calendar.update', { branchId: shift.branchId });
      await db.attendanceShift.delete({ where: { id } });
      await this.audit.log(db, actor, {
        action: 'delete',
        entity: 'attendance_shift',
        entityId: id,
        branchId: shift.branchId,
        details: { name: shift.name },
      });
      return { deleted: true };
    });
  }

  // --- Helpers ---------------------------------------------------------------------------------------

  private assertCanRead(actor: CurrentUser, place: { branchId: string | null }) {
    const permissions = [
      'attendance.policy.view',
      'attendance.policy.update',
      'attendance.calendar.view',
      'attendance.calendar.update',
      'attendance.record.view',
      'attendance.record.mark',
      'attendance.staff.self',
    ];
    const allowed = place.branchId
      ? permissions.some((p) => can(actor, p, place))
      : permissions.some((p) => canSomewhere(actor, p));
    if (!allowed) throw new NotFoundException('Not found');
  }

  private checkTimes(startsAt: string, endsAt: string) {
    if (minutesOf(startsAt) >= minutesOf(endsAt)) {
      throw new BadRequestException('The end time must be after the start time');
    }
  }

  private async checkShiftName(db: Db, branchId: string, name: string, id: string | null) {
    const clash = await db.attendanceShift.findFirst({
      where: { branchId, name, ...(id ? { id: { not: id } } : {}) },
    });
    if (clash) throw new BadRequestException(`A shift named "${name}" already exists here`);
  }

  /** Sections must be at the branch; a section or person can be on one shift only. */
  private async checkAssignments(
    db: Db,
    organizationId: string,
    branchId: string,
    dto: ShiftDto,
    id: string | null,
  ) {
    const classIds = dto.appliesTo === 'STUDENT' ? [...new Set(dto.classIds ?? [])] : [];
    const userIds = dto.appliesTo === 'STAFF' ? [...new Set(dto.userIds ?? [])] : [];
    const sections = await this.academic.sectionsOf(organizationId, branchId);
    const unknown = classIds.filter((c) => !sections.some((s) => s.id === c));
    if (unknown.length) throw new BadRequestException('Some sections are not at this branch');
    const others = await db.attendanceShift.findMany({
      where: { branchId, ...(id ? { id: { not: id } } : {}) },
    });
    for (const other of others) {
      if (
        classIds.some((c) => other.classIds.includes(c)) ||
        userIds.some((u) => other.userIds.includes(u))
      ) {
        throw new BadRequestException(`Some of them are already on the shift "${other.name}"`);
      }
    }
    return { classIds, userIds };
  }

  private async clearDefault(db: Db, branchId: string, appliesTo: AttendancePerson) {
    await db.attendanceShift.updateMany({
      where: { branchId, appliesTo, isDefault: true },
      data: { isDefault: false },
    });
  }
}
