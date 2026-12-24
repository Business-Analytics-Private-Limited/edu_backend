/**
 * ATTENDANCE REGISTERS: marking a section's register for a day (or a period), bulk marking,
 * changes and corrections, a record's history, the daily overview of a branch, and the section
 * and student reports.
 *
 * Rules (ADR-0021, ADR-0030, ADR-0039):
 *   - attendance is marked per SECTION and DAY, or per PERIOD where the branch marks per period
 *     (Settings → marking mode). With periods, each student's day is worked out from their
 *     period marks (dayFromPeriods), so every report reads the day the same way;
 *   - a section's register on a day = the students whose placement in that section covers that
 *     day (a student who changed section on 15 July is in the old register until 14 July);
 *   - only on a working day (weekly off days, Academic holidays and the branch's exceptions),
 *     never in the future, inside an academic year that isn't closed;
 *   - THE LOCK: a day more than `lockDays` back (default 7) can't be changed, unless the user
 *     has "attendance.record.unlock" and gives a reason;
 *   - the first marking of a day covers every student of the section;
 *   - records are never overwritten (records.ts). Changing TODAY needs "mark"; changing a past
 *     day is a correction: "attendance.record.correct" and a reason;
 *   - students on APPROVED leave are offered "On leave" in the register;
 *   - one current record per student and day: a student moved to another section on a day
 *     that was already marked in the old one keeps that mark (shown as "markedIn"); saving the
 *     new register moves it there as a new version. That alone is no correction;
 *   - "today" is the date in the organization's time zone.
 */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AttendanceStatus } from '@eduplatform/prisma-attendance';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, can } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AcademicClient } from '@app/common/clients/academic.client';
import type { ClassTree } from '@app/common/academic/class-tree';
import { AuditService } from '@app/common/audit/audit.service';
import { assertBranchInUse, findBranch } from '@app/common/academic/places';
import { StudentsClient } from '@app/common/clients/students.client';
import { emptyCounts, percentage } from './attendance-rules';
import { AttendanceSettingsService, EffectiveSettings } from './attendance-settings.service';
import {
  AttendanceSettingsDto,
  BulkMarkDto,
  DailySummaryQuery,
  HistoryQuery,
  MarkBandhDto,
  MarkSectionDto,
  RangeQuery,
  SectionReportQuery,
} from './dto/attendance.dto';
import { currentRecords, onApprovedLeave, recomputeDays, saveMark } from './records';
import { daysBefore, isoDay, parseDay, todayIn } from './working-days';

export { percentage } from './attendance-rules';

type Entry = MarkSectionDto['entries'][number];

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly academic: AcademicClient,
    private readonly students: StudentsClient,
    private readonly settings: AttendanceSettingsService,
  ) {}

  // --- The register of one section on one day (or period) -------------------------------------

  roster(
    organizationId: string,
    classId: string,
    day: string,
    period: number | undefined,
    actor: CurrentUser,
  ) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const ctx = await this.context(db, organizationId, classId, day, period);
      if (
        !can(actor, 'attendance.record.view', ctx.place) &&
        !can(actor, 'attendance.record.mark', ctx.place)
      ) {
        throw new NotFoundException('Section not found');
      }
      const students = ctx.year
        ? await this.students.placedIn(organizationId, ctx.section.id, ctx.year.id, ctx.date)
        : [];
      const ids = students.map((s) => s.studentId);
      const [{ records, byStudent }, leave] = await Promise.all([
        this.recordsOfDay(db, ctx, ids),
        onApprovedLeave(db, ids, ctx.date),
      ]);
      const lastMarked = records.reduce<(typeof records)[number] | null>(
        (latest, r) => (!latest || r.createdAt > latest.createdAt ? r : latest),
        null,
      );
      return {
        date: day,
        today: ctx.today,
        period: ctx.period,
        markingMode: ctx.settings.markingMode,
        periods: ctx.periods,
        lockDays: ctx.settings.lockDays,
        locked: this.isLocked(ctx),
        section: {
          id: ctx.section.id,
          name: ctx.section.name,
          label: ctx.label,
          branchId: ctx.section.branchId,
        },
        academicYear: ctx.year ? { id: ctx.year.id, name: ctx.year.name } : null,
        workingDay: ctx.working.working,
        reason: ctx.working.reason ?? null,
        marked: records.length > 0,
        lastMarkedBy: lastMarked
          ? { name: lastMarked.markedByName, at: lastMarked.createdAt }
          : null,
        /** Why this day can't be marked / changed here, or null if it can. */
        blocked: this.blockedReason(ctx),
        students: students.map((s) => {
          const r = byStudent.get(s.studentId);
          return {
            ...s,
            status: r?.status ?? null,
            remark: r?.remark ?? null,
            source: r?.source ?? null,
            recordId: r?.id ?? null,
            inTime: r?.inTime ?? null,
            corrected: r?.correctedFromId !== null && r?.correctedFromId !== undefined,
            onLeave: leave.has(s.studentId),
            // Marked that day in the section they moved from (saving this register moves it here).
            markedIn: r && r.classId !== classId ? ctx.tree.label(r.classId) : null,
          };
        }),
      };
    });
  }

  /** Marks (or changes) a section's attendance for a day or a period. */
  mark(organizationId: string, dto: MarkSectionDto, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const ctx = await this.context(db, organizationId, dto.classId, dto.date, dto.period);
      assertCan(actor, 'attendance.record.mark', ctx.place);
      await assertBranchInUse(this.academic, organizationId, ctx.place.branchId);
      const blocked = this.blockedReason(ctx);
      if (blocked) throw new BadRequestException(blocked);
      if (this.isLocked(ctx)) {
        if (!can(actor, 'attendance.record.unlock', ctx.place)) {
          throw new BadRequestException(
            `Days more than ${ctx.settings.lockDays} day(s) back are locked; an admin can unlock them`,
          );
        }
        if (!dto.reason?.trim()) {
          throw new BadRequestException('Give a reason for changing a locked day');
        }
      }

      const students = await this.students.placedIn(
        organizationId,
        ctx.section.id,
        ctx.year!.id,
        ctx.date,
      );
      const inSection = new Set(students.map((s) => s.studentId));
      const unknown = dto.entries.filter((e) => !inSection.has(e.studentId));
      if (unknown.length > 0) {
        throw new BadRequestException(
          `${unknown.length} student(s) are not in this section that day`,
        );
      }
      if (new Set(dto.entries.map((e) => e.studentId)).size !== dto.entries.length) {
        throw new BadRequestException('A student appears twice');
      }

      const { records: current, byStudent: currentByStudent } = await this.recordsOfDay(db, ctx, [
        ...inSection,
      ]);
      if (current.length === 0 && dto.entries.length !== students.length) {
        throw new BadRequestException(
          `Mark every student of the section (${students.length - dto.entries.length} missing)`,
        );
      }

      const isToday = dto.date === ctx.today;
      // A record from the section the student moved from goes along with them (a new version
      // here); that alone is no correction. A different status or remark is.
      const movedHere = (r: { classId: string }) => r.classId !== dto.classId;
      const differs = (r: { status: AttendanceStatus; remark: string | null }, e: Entry) =>
        r.status !== e.status || (r.remark ?? '') !== (e.remark ?? '');
      const corrections = dto.entries.filter((e) => {
        const r = currentByStudent.get(e.studentId);
        return r && differs(r, e);
      });
      if (corrections.length > 0 && !isToday) {
        assertCan(actor, 'attendance.record.correct', ctx.place);
        if (!dto.reason?.trim()) {
          throw new BadRequestException("Give a reason for changing a past day's attendance");
        }
      }

      const base = {
        classId: ctx.section.id,
        academicYearId: ctx.year!.id,
        branchId: ctx.place.branchId,
        date: ctx.date,
      };
      let marked = 0;
      let changed = 0;
      for (const e of dto.entries) {
        const old = currentByStudent.get(e.studentId);
        const reason = old
          ? movedHere(old) && !differs(old, e)
            ? dto.reason?.trim() || `Moved here from ${ctx.tree.label(old.classId)}`
            : isToday
              ? dto.reason?.trim() || 'Changed the same day'
              : dto.reason!.trim()
          : null;
        const result = await saveMark(
          db,
          organizationId,
          actor,
          {
            ...base,
            studentId: e.studentId,
            period: ctx.period,
            status: e.status,
            remark: e.remark ?? null,
            source: 'MANUAL',
          },
          old,
          reason,
        );
        if (result === 'added') marked++;
        if (result === 'changed') changed++;
      }
      if (ctx.period > 0 && marked + changed > 0) {
        await recomputeDays(db, organizationId, actor, base, [...inSection]);
      }

      if (marked + changed > 0) {
        await this.audit.log(db, actor, {
          action: corrections.length > 0 && !isToday ? 'correct attendance' : 'mark attendance',
          entity: 'attendance',
          entityId: ctx.section.id,
          ...ctx.place,
          details: {
            section: ctx.label,
            date: dto.date,
            period: ctx.period || undefined,
            marked,
            changed,
            reason: dto.reason,
            unlocked: this.isLocked(ctx) || undefined,
          },
        });
      }
      return { marked, changed };
    });
  }

  /**
   * Marks every section of the list that isn't marked yet on the day (or period) with one
   * status, usually "Present"; students on approved leave get "On leave". Sections already
   * marked, or that can't be marked, are skipped with the reason.
   */
  bulkMark(organizationId: string, dto: BulkMarkDto, actor: CurrentUser) {
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        const results: { classId: string; section: string; marked: number; skipped?: string }[] =
          [];
        for (const classId of [...new Set(dto.classIds)]) {
          const ctx = await this.context(db, organizationId, classId, dto.date, dto.period);
          assertCan(actor, 'attendance.record.mark', ctx.place);
          await assertBranchInUse(this.academic, organizationId, ctx.place.branchId);
          const skip = (skipped: string) =>
            results.push({ classId, section: ctx.label, marked: 0, skipped });
          const blocked = this.blockedReason(ctx);
          if (blocked) {
            skip(blocked);
            continue;
          }
          if (this.isLocked(ctx)) {
            skip('The day is locked');
            continue;
          }
          const students = await this.students.placedIn(
            organizationId,
            classId,
            ctx.year!.id,
            ctx.date,
          );
          const ids = students.map((s) => s.studentId);
          const { records, byStudent } = await this.recordsOfDay(db, ctx, ids);
          if (records.length > 0) {
            skip('Already marked');
            continue;
          }
          const leave = await onApprovedLeave(db, ids, ctx.date);
          const base = {
            classId,
            academicYearId: ctx.year!.id,
            branchId: ctx.place.branchId,
            date: ctx.date,
          };
          let marked = 0;
          for (const s of students) {
            // Someone already marked in the section they moved from keeps that mark.
            if (byStudent.has(s.studentId)) continue;
            await saveMark(
              db,
              organizationId,
              actor,
              {
                ...base,
                studentId: s.studentId,
                period: ctx.period,
                status: leave.has(s.studentId) ? 'ON_LEAVE' : dto.status,
                source: 'MANUAL',
              },
              null,
              null,
            );
            marked++;
          }
          if (ctx.period > 0 && marked > 0) {
            await recomputeDays(db, organizationId, actor, base, ids);
          }
          results.push({ classId, section: ctx.label, marked });
        }
        const total = results.reduce((sum, r) => sum + r.marked, 0);
        if (total > 0) {
          await this.audit.log(db, actor, {
            action: 'bulk mark attendance',
            entity: 'attendance',
            details: {
              date: dto.date,
              period: dto.period || undefined,
              status: dto.status,
              sections: results.filter((r) => r.marked > 0).map((r) => r.section),
              marked: total,
            },
          });
        }
        return { marked: total, sections: results };
      },
      { timeoutMs: 60_000 },
    );
  }

  /** Every version of a student's record for a day (or period), newest first. */
  history(organizationId: string, query: HistoryQuery, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const student = await this.students.find(organizationId, query.studentId);
      if (!student || !can(actor, 'attendance.record.view', { branchId: student.branchId })) {
        throw new NotFoundException('Student not found');
      }
      const date = this.day(query.date);
      const versions = await db.attendanceRecord.findMany({
        where: { studentId: student.id, date, period: query.period ?? 0 },
        orderBy: { createdAt: 'desc' },
      });
      const tree = await this.academic.classTree(organizationId);
      return {
        student: { id: student.id, fullName: student.fullName, admissionNo: student.admissionNo },
        date: query.date,
        period: query.period ?? 0,
        versions: versions.map((v) => ({
          id: v.id,
          status: v.status,
          remark: v.remark,
          source: v.source,
          section: tree.label(v.classId),
          current: v.isCurrent,
          reason: v.correctionReason,
          inTime: v.inTime,
          outTime: v.outTime,
          by: v.markedByName,
          at: v.createdAt,
        })),
      };
    });
  }

  // --- A branch's day at a glance --------------------------------------------------------------

  dailySummary(organizationId: string, query: DailySummaryQuery, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const branch = await findBranch(this.academic, organizationId, query.branchId);
      const place = { branchId: branch.id };
      if (
        !can(actor, 'attendance.record.view', place) &&
        !can(actor, 'attendance.record.mark', place)
      ) {
        throw new NotFoundException('Branch not found');
      }
      const settings = await this.settings.effective(db, organizationId, branch.id);
      const date = this.day(query.date);
      const [working, year, sections, periods] = await Promise.all([
        this.settings.dayInfo(db, organizationId, branch.id, date),
        this.academic.yearOn(organizationId, date),
        this.academic.sectionsOf(organizationId, branch.id),
        this.settings.periodsOf(db, branch.id),
      ]);
      const [enrolled, records, periodRecords] = await Promise.all([
        year
          ? this.students.countsBySection(organizationId, branch.id, year.id, date)
          : new Map<string, number>(),
        db.attendanceRecord.groupBy({
          by: ['classId', 'status'],
          where: { branchId: branch.id, date, period: 0, isCurrent: true },
          _count: { _all: true },
        }),
        db.attendanceRecord.groupBy({
          by: ['classId', 'period'],
          where: { branchId: branch.id, date, period: { gt: 0 }, isCurrent: true },
        }),
      ]);
      const rows = sections.map((section) => {
        const counts = emptyCounts();
        for (const r of records.filter((r) => r.classId === section.id))
          counts[r.status] = r._count._all;
        const markedCount = Object.values(counts).reduce((a, b) => a + b, 0);
        return {
          section: { id: section.id, name: section.name },
          students: enrolled.get(section.id) ?? 0,
          marked: markedCount > 0,
          periodsMarked: periodRecords.filter((p) => p.classId === section.id).length,
          counts,
        };
      });
      return {
        date: query.date,
        today: todayIn(settings.timeZone),
        branch: { id: branch.id, name: branch.name },
        markingMode: settings.markingMode,
        periods: periods.length,
        academicYear: year ? { id: year.id, name: year.name } : null,
        workingDay: working.working,
        reason: working.reason ?? null,
        sections: rows.filter((r) => r.students > 0 || r.marked),
      };
    });
  }

  /**
   * Marks a day as Bandh / Holiday for a branch: preserves existing Present/biometric marks
   * and marks all remaining unmarked students as `HOLIDAY` (so their attendance % is unaffected).
   * It decides the day for a whole branch, so it takes the right to set the branch's working days
   * (not just to mark a register), and it follows the lock like every other mark.
   */
  markBandhDay(organizationId: string, dto: MarkBandhDto, actor: CurrentUser) {
    const { branchId, date: dateStr } = dto;
    const reason = dto.reason?.trim() || 'Bandh / Holiday';
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        const branch = await this.academic.branch(organizationId, branchId);
        const place = { branchId: branch.id };
        assertCan(actor, 'attendance.calendar.update', place);
        await assertBranchInUse(this.academic, organizationId, branch.id);
        const date = this.day(dateStr);
        const { timeZone, lockDays } = await this.settings.effective(db, organizationId, branch.id);
        const today = todayIn(timeZone);
        if (dateStr > today) {
          throw new BadRequestException(
            'This day is in the future: add it to the working days as a holiday instead',
          );
        }
        if (dateStr < daysBefore(today, lockDays)) {
          if (!can(actor, 'attendance.record.unlock', place)) {
            throw new BadRequestException(
              `Days more than ${lockDays} day(s) back are locked; an admin can unlock them`,
            );
          }
          if (!dto.reason?.trim()) {
            throw new BadRequestException('Give a reason for changing a locked day');
          }
        }
        const year = await this.academic.yearOn(organizationId, date);
        if (!year) throw new BadRequestException('No academic year for this date');
        if (year.status === 'CLOSED') {
          throw new BadRequestException(`The academic year ${year.name} is closed`);
        }
        const sections = await this.academic.sectionsOf(organizationId, branch.id);
        let markedHoliday = 0;
        for (const section of sections) {
          const students = await this.students.placedIn(organizationId, section.id, year.id, date);
          if (!students.length) continue;
          const existing = await currentRecords(
            db,
            students.map((s) => s.studentId),
            date,
            0,
          );
          for (const student of students) {
            if (existing.has(student.studentId)) continue;
            await saveMark(
              db,
              organizationId,
              actor,
              {
                studentId: student.studentId,
                classId: section.id,
                academicYearId: year.id,
                branchId: branch.id,
                date,
                period: 0,
                status: 'HOLIDAY' as AttendanceStatus,
                remark: reason,
                source: 'MANUAL',
                inTime: null,
                outTime: null,
              },
              undefined,
              reason,
            );
            markedHoliday++;
          }
        }
        await this.audit.log(db, actor, {
          action: 'mark bandh day',
          entity: 'attendance_working_day',
          entityId: branch.id,
          branchId: branch.id,
          details: { date: dateStr, reason, markedHoliday },
        });
        return { markedHoliday };
      },
      { timeoutMs: 60_000 },
    );
  }

  // --- Reports ---------------------------------------------------------------------------------

  /** Each student of a section over a date range: counts and percentage. */
  sectionReport(organizationId: string, query: SectionReportQuery, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const section = await this.academic.section(organizationId, query.classId);
      const place = { branchId: section.branchId };
      assertCan(actor, 'attendance.report.view', place);
      const { from, to } = this.range(query);
      const settings = await this.settings.effective(db, organizationId, section.branchId);
      const today = this.day(todayIn(settings.timeZone));
      const until = to < today ? to : today;

      const records = await db.attendanceRecord.findMany({
        where: { classId: section.id, date: { gte: from, lte: to }, period: 0, isCurrent: true },
        select: { studentId: true, status: true, date: true },
      });
      const studentIds = [...new Set(records.map((r) => r.studentId))];
      const [students, rollNos] = await Promise.all([
        this.students.many(organizationId, studentIds),
        this.students.rollNos(organizationId, section.id, studentIds),
      ]);
      const rows = students
        .map((s) => {
          const counts = emptyCounts();
          for (const r of records.filter((r) => r.studentId === s.id)) counts[r.status]++;
          return {
            studentId: s.id,
            fullName: s.fullName,
            admissionNo: s.admissionNo,
            rollNo: rollNos.get(s.id) ?? null,
            counts,
            percentage: percentage(counts),
          };
        })
        .sort(
          (a, b) =>
            (a.rollNo ?? '').localeCompare(b.rollNo ?? '', undefined, { numeric: true }) ||
            a.fullName.localeCompare(b.fullName),
        );

      const markedDays = new Set(records.map((r) => isoDay(r.date))).size;
      const workingDays =
        from <= until
          ? (await this.settings.workingDays(db, organizationId, section.branchId, from, until))
              .length
          : 0;
      const tree = await this.academic.classTree(organizationId);
      return {
        section: { id: section.id, name: tree.label(section.id) },
        from: query.from,
        to: query.to,
        threshold: settings.threshold,
        workingDays,
        markedDays,
        unmarkedDays: Math.max(0, workingDays - markedDays),
        students: rows,
      };
    });
  }

  /** One student's attendance over a date range: summary and day by day. */
  studentReport(organizationId: string, studentId: string, query: RangeQuery, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const student = await this.students.find(organizationId, studentId);
      if (!student) throw new NotFoundException('Student not found');
      const place = { branchId: student.branchId };
      if (!can(actor, 'attendance.record.view', place))
        throw new NotFoundException('Student not found');
      const { from, to } = this.range(query);
      const records = await db.attendanceRecord.findMany({
        where: { studentId, date: { gte: from, lte: to }, period: 0, isCurrent: true },
        orderBy: { date: 'desc' },
        select: {
          date: true,
          status: true,
          remark: true,
          source: true,
          correctedFromId: true,
          correctionReason: true,
        },
      });
      const counts = emptyCounts();
      for (const r of records) counts[r.status]++;
      return {
        from: query.from,
        to: query.to,
        counts,
        percentage: percentage(counts),
        days: records.map((r) => ({
          date: isoDay(r.date),
          status: r.status,
          remark: r.remark,
          source: r.source,
          corrected: r.correctedFromId !== null,
          correctionReason: r.correctionReason,
        })),
      };
    });
  }

  // --- Settings (the older screen: time zone and lock) -------------------------------------------

  /** PUT /organization/attendance-settings, kept for the existing screen and API users. */
  updateSettings(organizationId: string, dto: AttendanceSettingsDto, actor: CurrentUser) {
    return this.settings.update(
      organizationId,
      { timeZone: dto.timeZone, lockDays: dto.correctionDays },
      actor,
    );
  }

  // --- Helpers -----------------------------------------------------------------------------------

  /** Everything needed to mark one section on one day (or period). */
  private async context(
    db: Db,
    organizationId: string,
    classId: string,
    day: string,
    period: number | undefined,
  ) {
    const section = await this.academic.section(organizationId, classId);
    const date = this.day(day);
    const [settings, working, year, tree, periods] = await Promise.all([
      this.settings.effective(db, organizationId, section.branchId),
      this.settings.dayInfo(db, organizationId, section.branchId, date),
      this.academic.yearOn(organizationId, date),
      this.academic.classTree(organizationId),
      this.settings.periodsOf(db, section.branchId),
    ]);
    const p = period ?? 0;
    if (p > 0 && !periods.some((x) => x.number === p)) {
      throw new BadRequestException(`This branch has no period ${p}`);
    }
    return {
      section,
      label: tree.label(section.id),
      tree: tree as ClassTree,
      settings: settings as EffectiveSettings,
      periods,
      period: p,
      date,
      day,
      today: todayIn(settings.timeZone),
      working,
      year,
      place: { branchId: section.branchId },
    };
  }

  private blockedReason(ctx: Awaited<ReturnType<AttendanceService['context']>>): string | null {
    if (ctx.day > ctx.today) return 'Attendance cannot be marked for a future day';
    if (!ctx.working.working) return `Not a working day: ${ctx.working.reason}`;
    if (!ctx.year) return 'No academic year covers this day';
    if (ctx.year.status === 'CLOSED') return `The academic year ${ctx.year.name} is closed`;
    if (ctx.settings.markingMode === 'PERIOD' && ctx.period === 0) {
      return 'This branch marks attendance per period: choose a period';
    }
    if (ctx.settings.markingMode === 'DAILY' && ctx.period > 0) {
      return 'This branch marks attendance for the whole day';
    }
    return null;
  }

  /** Older than the lock (Settings → lock days)? */
  private isLocked(ctx: Awaited<ReturnType<AttendanceService['context']>>): boolean {
    return ctx.day < daysBefore(ctx.today, ctx.settings.lockDays);
  }

  /**
   * The current records of a register's day (or period): `records` = those marked in this
   * section (was it marked here?), `byStudent` = each listed student's record wherever it was
   * marked. A student who moved here that day may already be marked in the section they came
   * from; there is only one current record per student, day and period.
   */
  private async recordsOfDay(
    db: Db,
    ctx: Awaited<ReturnType<AttendanceService['context']>>,
    studentIds: string[],
  ) {
    const listed = new Set(studentIds);
    const found = await db.attendanceRecord.findMany({
      where: {
        date: ctx.date,
        period: ctx.period,
        isCurrent: true,
        OR: [{ classId: ctx.section.id }, { studentId: { in: [...listed] } }],
      },
    });
    return {
      records: found.filter((r) => r.classId === ctx.section.id),
      byStudent: new Map(found.filter((r) => listed.has(r.studentId)).map((r) => [r.studentId, r])),
    };
  }

  private day(value: string): Date {
    const date = parseDay(value);
    if (!date) throw new BadRequestException(`"${value}" is not a date (YYYY-MM-DD)`);
    return date;
  }

  private range(query: RangeQuery) {
    const from = this.day(query.from);
    const to = this.day(query.to);
    if (from > to) throw new BadRequestException('"from" must be on or before "to"');
    if ((to.getTime() - from.getTime()) / 86_400_000 > 400) {
      throw new BadRequestException('Choose a range of at most about a year');
    }
    return { from, to };
  }
}
