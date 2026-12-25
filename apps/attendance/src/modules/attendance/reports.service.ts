/**
 * ATTENDANCE REPORTS (ADR-0039). Each report is one table (ReportTable), shown on the screen
 * or downloaded as CSV, Excel or PDF (report-export.ts).
 *
 *   daily               a branch's day: each section's counts
 *   monthly-register    a section's month: one row per student, one column per day (P / A ...)
 *   student-percentage  each student of a section (or a branch) over a range: counts and %
 *   class-summary       each section of a branch over a range: students, marked days, average %
 *   staff               each staff member of a branch over a range: counts and %
 *   defaulters          students of a branch (or section) under the threshold over a range
 *
 * attendance.report.view at the branch to see a report (staff: attendance.staff.view too);
 * attendance.report.export to download it.
 */
import { BadRequestException, Injectable } from '@nestjs/common';
import type { AttendanceStatus } from '@eduplatform/prisma-attendance';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AcademicClient } from '@app/common/clients/academic.client';
import { findBranch } from '@app/common/academic/places';
import { StudentsClient } from '@app/common/clients/students.client';
import { IdentityClient } from '@app/common/clients/identity.client';
import { Counts, emptyCounts, percentage, SHORT } from './attendance-rules';
import { AttendanceSettingsService } from './attendance-settings.service';
import { ReportKind, ReportQuery } from './dto/reports.dto';
import { Cell, ReportTable } from './report-export';
import { addDays, eachDay, isoDay, parseDay, todayIn } from './working-days';

const COUNT_COLUMNS = [
  { key: 'present', label: 'Present' },
  { key: 'absent', label: 'Absent' },
  { key: 'late', label: 'Late' },
  { key: 'halfDay', label: 'Half day' },
  { key: 'leave', label: 'Leave' },
  { key: 'percentage', label: '%' },
];

function countCells(c: Counts) {
  return {
    present: c.PRESENT,
    absent: c.ABSENT,
    late: c.LATE,
    halfDay: c.HALF_DAY,
    leave: c.ON_LEAVE,
    percentage: percentage(c),
  };
}

function tally(rows: { status: AttendanceStatus }[]): Counts {
  const counts = emptyCounts();
  for (const r of rows) counts[r.status]++;
  return counts;
}

const nice = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly academic: AcademicClient,
    private readonly students: StudentsClient,
    private readonly staff: IdentityClient,
    private readonly settings: AttendanceSettingsService,
  ) {}

  build(organizationId: string, kind: ReportKind, query: ReportQuery, actor: CurrentUser) {
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        // The place of the report: the section's branch, or the branch.
        let branchId = query.branchId;
        if (query.classId) {
          const section = await this.academic.section(organizationId, query.classId);
          branchId = section.branchId;
        }
        if (!branchId) throw new BadRequestException('Choose a branch or a section');
        const branch = await findBranch(this.academic, organizationId, branchId);
        const place = { branchId: branch.id };
        assertCan(
          actor,
          kind === 'staff' ? 'attendance.staff.view' : 'attendance.report.view',
          place,
        );
        if (query.format && query.format !== 'json') {
          assertCan(actor, 'attendance.report.export', place);
        }
        const settings = await this.settings.effective(db, organizationId, branch.id);
        const today = todayIn(settings.timeZone);
        const ctx = { db, organizationId, branch, query, today, threshold: settings.threshold };
        switch (kind) {
          case 'daily':
            return this.daily(ctx);
          case 'monthly-register':
            return this.monthlyRegister(ctx);
          case 'student-percentage':
            return this.studentPercentage(ctx, false);
          case 'defaulters':
            return this.studentPercentage(ctx, true);
          case 'class-summary':
            return this.classSummary(ctx);
          case 'staff':
            return this.staffReport(ctx);
        }
      },
      { timeoutMs: 60_000 },
    );
  }

  // --- The reports -------------------------------------------------------------------------------

  private async daily(ctx: Ctx): Promise<ReportTable> {
    const day = ctx.query.date ?? ctx.today;
    const date = parse(day);
    const [sections, year] = await Promise.all([
      this.academic.sectionsOf(ctx.organizationId, ctx.branch.id),
      this.academic.yearOn(ctx.organizationId, date),
    ]);
    const [enrolled, records] = await Promise.all([
      year
        ? this.students.countsBySection(ctx.organizationId, ctx.branch.id, year.id, date)
        : new Map<string, number>(),
      ctx.db.attendanceRecord.findMany({
        where: { branchId: ctx.branch.id, date, period: 0, isCurrent: true },
        select: { classId: true, status: true },
      }),
    ]);
    const rows = sections
      .map((s) => {
        const counts = tally(records.filter((r) => r.classId === s.id));
        const marked = Object.values(counts).reduce((a, b) => a + b, 0);
        return {
          section: s.name,
          students: enrolled.get(s.id) ?? 0,
          marked: marked > 0 ? 'Yes' : 'No',
          ...countCells(counts),
        };
      })
      .filter((r) => r.students > 0 || r.marked === 'Yes');
    return {
      title: 'Daily attendance',
      subtitle: `${ctx.branch.name} · ${nice(day)}`,
      columns: [
        { key: 'section', label: 'Section' },
        { key: 'students', label: 'Students' },
        { key: 'marked', label: 'Marked' },
        ...COUNT_COLUMNS,
      ],
      rows,
    };
  }

  private async monthlyRegister(ctx: Ctx): Promise<ReportTable> {
    if (!ctx.query.classId) throw new BadRequestException('Choose a section');
    const month = ctx.query.month ?? ctx.today.slice(0, 7);
    const from = parse(`${month}-01`);
    const next = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
    const to = addDays(next, -1);
    const section = await this.academic.section(ctx.organizationId, ctx.query.classId);
    const tree = await this.academic.classTree(ctx.organizationId);
    const [records, calendar] = await Promise.all([
      ctx.db.attendanceRecord.findMany({
        where: { classId: section.id, date: { gte: from, lte: to }, period: 0, isCurrent: true },
        select: { studentId: true, date: true, status: true },
      }),
      this.settings.calendar(ctx.db, ctx.organizationId, ctx.branch.id, from, to),
    ]);
    // Everyone placed in the section at the end of the month (or today), plus anyone with a
    // record there that month.
    const lastDay = to < parse(ctx.today) ? to : parse(ctx.today);
    const year = await this.academic.yearOn(ctx.organizationId, lastDay);
    const placed = year
      ? await this.students.placedIn(ctx.organizationId, section.id, year.id, lastDay)
      : [];
    const ids = [
      ...new Set([...placed.map((p) => p.studentId), ...records.map((r) => r.studentId)]),
    ];
    const [people, rolls] = await Promise.all([
      this.students.many(ctx.organizationId, ids),
      this.students.rollNos(ctx.organizationId, section.id, ids),
    ]);
    const days = eachDay(from, to).map(isoDay);
    const rows = people
      .map((p) => {
        const mine = records.filter((r) => r.studentId === p.id);
        const row: Record<string, Cell> = {
          roll: rolls.get(p.id) ?? null,
          name: p.fullName,
        };
        for (const d of days) {
          const r = mine.find((x) => isoDay(x.date) === d);
          row[d] = r ? SHORT[r.status] : calendar.get(d)?.working ? '' : '-';
        }
        const all: Record<string, Cell> = { ...row, ...countCells(tally(mine)) };
        return all;
      })
      .sort(
        (a, b) =>
          String(a.roll ?? '~').localeCompare(String(b.roll ?? '~'), undefined, {
            numeric: true,
          }) || String(a.name).localeCompare(String(b.name)),
      );
    return {
      title: 'Monthly attendance register',
      subtitle: `${tree.label(section.id)} · ${ctx.branch.name} · ${month} · P present, A absent, L late, H half day, Lv leave, - not a working day`,
      columns: [
        { key: 'roll', label: 'Roll' },
        { key: 'name', label: 'Student' },
        ...days.map((d) => ({ key: d, label: String(Number(d.slice(8))) })),
        { key: 'present', label: 'P' },
        { key: 'absent', label: 'A' },
        { key: 'percentage', label: '%' },
      ],
      rows,
    };
  }

  /** Each student's counts and %; `onlyDefaulters` keeps those under the threshold. */
  private async studentPercentage(ctx: Ctx, onlyDefaulters: boolean): Promise<ReportTable> {
    const { from, to, label } = this.range(ctx);
    const tree = await this.academic.classTree(ctx.organizationId);
    // Counted by the database: a year of a large branch is a million records.
    const groups = await ctx.db.attendanceRecord.groupBy({
      by: ['studentId', 'classId', 'status'],
      where: {
        ...(ctx.query.classId ? { classId: ctx.query.classId } : { branchId: ctx.branch.id }),
        date: { gte: from, lte: to },
        period: 0,
        isCurrent: true,
      },
      _count: { _all: true },
      _max: { date: true },
    });
    // Each student's counts, and the section of their latest day.
    const byStudent = new Map<string, { counts: Counts; classId: string; latest: Date }>();
    for (const g of groups) {
      const latest = g._max.date!;
      const mine = byStudent.get(g.studentId) ?? {
        counts: emptyCounts(),
        classId: g.classId,
        latest,
      };
      mine.counts[g.status] += g._count._all;
      if (latest > mine.latest) Object.assign(mine, { classId: g.classId, latest });
      byStudent.set(g.studentId, mine);
    }
    const people = await this.students.many(ctx.organizationId, [...byStudent.keys()]);
    let rows = people.map((p) => {
      const mine = byStudent.get(p.id)!;
      return {
        name: p.fullName,
        admissionNo: p.admissionNo,
        section: tree.label(mine.classId),
        ...countCells(mine.counts),
      };
    });
    if (onlyDefaulters) {
      rows = rows
        .filter((r) => r.percentage !== null && Number(r.percentage) < ctx.threshold)
        .sort((a, b) => Number(a.percentage) - Number(b.percentage));
    } else {
      rows.sort((a, b) => a.section.localeCompare(b.section) || a.name.localeCompare(b.name));
    }
    const where = ctx.query.classId ? tree.label(ctx.query.classId) : ctx.branch.name;
    return {
      title: onlyDefaulters
        ? `Defaulters (under ${ctx.threshold}%)`
        : 'Student attendance percentage',
      subtitle: `${where} · ${label}`,
      columns: [
        { key: 'name', label: 'Student' },
        { key: 'admissionNo', label: 'Admission no' },
        { key: 'section', label: 'Section' },
        ...COUNT_COLUMNS,
      ],
      rows,
    };
  }

  private async classSummary(ctx: Ctx): Promise<ReportTable> {
    const { from, to, until, label } = this.range(ctx);
    const where = {
      branchId: ctx.branch.id,
      date: { gte: from, lte: to },
      period: 0,
      isCurrent: true,
    };
    // Counted by the database, as in studentPercentage.
    const [sections, groups, days, working] = await Promise.all([
      this.academic.sectionsOf(ctx.organizationId, ctx.branch.id),
      ctx.db.attendanceRecord.groupBy({
        by: ['classId', 'studentId', 'status'],
        where,
        _count: { _all: true },
      }),
      ctx.db.attendanceRecord.groupBy({ by: ['classId', 'date'], where }),
      from <= until
        ? this.settings.workingDays(ctx.db, ctx.organizationId, ctx.branch.id, from, until)
        : Promise.resolve([] as string[]),
    ]);
    const rows = sections
      .map((s) => {
        const students = new Map<string, Counts>();
        for (const g of groups.filter((g) => g.classId === s.id)) {
          const counts = students.get(g.studentId) ?? emptyCounts();
          counts[g.status] += g._count._all;
          students.set(g.studentId, counts);
        }
        const perStudent = [...students.values()].map(percentage);
        const known = perStudent.filter((p): p is number => p !== null);
        return {
          section: s.name,
          students: students.size,
          workingDays: working.length,
          markedDays: days.filter((d) => d.classId === s.id).length,
          average: known.length
            ? Math.round((known.reduce((a, b) => a + b, 0) / known.length) * 10) / 10
            : null,
          defaulters: known.filter((p) => p < ctx.threshold).length,
        };
      })
      .filter((r) => r.students > 0);
    return {
      title: 'Class summary',
      subtitle: `${ctx.branch.name} · ${label} · defaulters under ${ctx.threshold}%`,
      columns: [
        { key: 'section', label: 'Section' },
        { key: 'students', label: 'Students' },
        { key: 'workingDays', label: 'Working days' },
        { key: 'markedDays', label: 'Marked days' },
        { key: 'average', label: 'Average %' },
        { key: 'defaulters', label: 'Defaulters' },
      ],
      rows,
    };
  }

  private async staffReport(ctx: Ctx): Promise<ReportTable> {
    const { from, to, label } = this.range(ctx);
    const [people, records] = await Promise.all([
      this.staff.staffAtBranch(ctx.organizationId, ctx.branch.id),
      ctx.db.attendanceStaffRecord.findMany({
        where: { branchId: ctx.branch.id, date: { gte: from, lte: to }, isCurrent: true },
        select: { userId: true, status: true },
      }),
    ]);
    return {
      title: 'Staff attendance',
      subtitle: `${ctx.branch.name} · ${label}`,
      columns: [{ key: 'name', label: 'Name' }, { key: 'roles', label: 'Roles' }, ...COUNT_COLUMNS],
      rows: people.map((p) => ({
        name: p.name,
        roles: p.roleNames.join(', '),
        ...countCells(tally(records.filter((r) => r.userId === p.id))),
      })),
    };
  }

  // --- Helpers -----------------------------------------------------------------------------------

  /** from / to (default: this month so far), at most about a year. */
  private range(ctx: Ctx) {
    const fromDay = ctx.query.from ?? `${ctx.today.slice(0, 8)}01`;
    const toDay = ctx.query.to ?? ctx.today;
    const from = parse(fromDay);
    const to = parse(toDay);
    if (from > to) throw new BadRequestException('"from" must be on or before "to"');
    if ((to.getTime() - from.getTime()) / 86_400_000 > 400) {
      throw new BadRequestException('Choose a range of at most about a year');
    }
    const today = parse(ctx.today);
    return {
      from,
      to,
      until: to < today ? to : today,
      label: `${nice(fromDay)} to ${nice(toDay)}`,
    };
  }
}

interface Ctx {
  db: Db;
  organizationId: string;
  branch: { id: string; name: string };
  query: ReportQuery;
  today: string;
  threshold: number;
}

function parse(day: string): Date {
  const date = parseDay(day);
  if (!date) throw new BadRequestException(`"${day}" is not a date`);
  return date;
}
