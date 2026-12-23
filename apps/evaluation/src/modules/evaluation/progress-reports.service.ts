/**
 * PROGRESS REPORTS (ADR-0042): the +2 report card. Where a report card (ADR-0037) is about one
 * exam, this is a student's whole record: for each exam type (MAINS, ADV, IPE ...) every exam
 * with marks, ranks, total, percentage and the CPI, next to the class average and the five best
 * totals; then the public exam results and the attendance per month.
 *
 *   one / onePdf     a student ("evaluation.marks.view" at the student's branch)
 *   sectionPdf       every student of a section, in one PDF
 *   marksReport      chosen students (e.g. the top rankers) x every exam of some types, for a CSV
 *
 * CPI (Cumulative Performance Index): the average percentage of the student's exams of that type
 * so far, in the chosen period; see cpiSeries(). Marks and ranks come from computeResults, so
 * they are the same as on the results screen.
 */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '@app/common/audit/audit.service';
import { AcademicClient } from '@app/common/clients/academic.client';
import { AttendanceClient, type StudentAttendance } from '@app/common/clients/attendance.client';
import { StudentsClient } from '@app/common/clients/students.client';
import { TenantClient } from '@app/common/clients/tenant.client';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, can } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import {
  MarksReportDto,
  ProgressReportQuery,
  SectionProgressReportsQuery,
} from './dto/progress-reports.dto';
import { examContext } from './exams.service';
import { average, classFigures, computeResults, wrote } from './marks.service';
import { progressReportsPdf, type ProgressReportPage } from './progress-report-pdf';
import { PublicExamsService } from './public-exams.service';
import { ReportCardsService } from './report-cards.service';

const iso = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class ProgressReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly tenant: TenantClient,
    private readonly academic: AcademicClient,
    private readonly students: StudentsClient,
    private readonly attendance: AttendanceClient,
    private readonly publicExams: PublicExamsService,
    private readonly reportCards: ReportCardsService,
  ) {}

  /** One student's progress report, as data for the screen. */
  one(organizationId: string, studentId: string, query: ProgressReportQuery, actor: CurrentUser) {
    return this.prisma.forOrganization(
      organizationId,
      async (db) => (await this.oneIn(db, organizationId, studentId, query, actor)).report,
      { timeoutMs: 60_000 },
    );
  }

  onePdf(
    organizationId: string,
    studentId: string,
    query: ProgressReportQuery,
    actor: CurrentUser,
  ) {
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        const { report } = await this.oneIn(db, organizationId, studentId, query, actor);
        const pages = await this.pages(db, organizationId, [report]);
        return {
          pdf: await progressReportsPdf(pages),
          fileName: safe(`${report.student.admissionNo} progress report.pdf`),
        };
      },
      { timeoutMs: 60_000 },
    );
  }

  /** The reports of everyone placed in a section during the year. */
  async sectionPdf(organizationId: string, query: SectionProgressReportsQuery, actor: CurrentUser) {
    const [section, year] = await Promise.all([
      this.academic.section(organizationId, query.sectionId, 'Choose a section'),
      this.academic.academicYear(organizationId, query.academicYearId),
    ]);
    assertCan(actor, 'evaluation.marks.view', { branchId: section.branchId });
    if (!year) throw new BadRequestException('Academic year not found');
    const placements = await this.students.placementsDuring(
      organizationId,
      year.id,
      [section.id],
      year.startsOn,
      year.endsOn,
    );
    const ids = [...new Set(placements.map((p) => p.studentId))];
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        const reports = await this.reportsOf(db, organizationId, ids, query);
        const pages = await this.pages(db, organizationId, reports);
        await this.audit.log(db, actor, {
          action: 'print progress reports',
          entity: 'class',
          entityId: section.id,
          branchId: section.branchId,
          details: { reports: reports.length, from: query.from, to: query.to },
        });
        return {
          pdf: await progressReportsPdf(pages),
          fileName: safe(`${section.name} progress reports.pdf`),
        };
      },
      { timeoutMs: 300_000 },
    );
  }

  /**
   * Chosen students x every exam of the chosen types in the period: marks, ranks, and how many
   * exams each student wrote or missed. Students at branches the user may not see are left out.
   */
  async marksReport(organizationId: string, dto: MarksReportDto, actor: CurrentUser) {
    if (dto.from > dto.to) throw new BadRequestException('"From" is after "To"');
    const people = (await this.students.many(organizationId, dto.studentIds)).filter((s) =>
      can(actor, 'evaluation.marks.view', { branchId: s.branchId }),
    );
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        const ids = people.map((p) => p.id);
        const exams = await this.examsOf(db, organizationId, ids, dto);
        const students = people
          .map((p) => {
            const results = Object.fromEntries(
              exams.flatMap((e) => {
                const own = e.of(p.id);
                return own && own.attended ? [[e.id, own]] : [];
              }),
            );
            const attended = Object.keys(results).length;
            return { ...p, attended, absent: exams.length - attended, results };
          })
          .sort((a, b) => a.admissionNo.localeCompare(b.admissionNo, undefined, { numeric: true }));
        return { exams: exams.map(({ of: _of, ...e }) => e), students };
      },
      { timeoutMs: 120_000 },
    );
  }

  // --- helpers -------------------------------------------------------------------------------------

  private async oneIn(
    db: Db,
    organizationId: string,
    studentId: string,
    query: ProgressReportQuery,
    actor: CurrentUser,
  ) {
    const student = await this.students.find(organizationId, studentId);
    if (!student) throw new NotFoundException('Student not found');
    assertCan(actor, 'evaluation.marks.view', { branchId: student.branchId });
    const [report] = await this.reportsOf(db, organizationId, [studentId], query);
    return { report };
  }

  /** The reports of some students, in the order given. */
  private async reportsOf(
    db: Db,
    organizationId: string,
    studentIds: string[],
    query: ProgressReportQuery,
  ) {
    if (query.from && query.to && query.from > query.to)
      throw new BadRequestException('"From" is after "To"');
    const [organization, people, tree, branches, years, exams, publicResults] = await Promise.all([
      this.tenant.organization(organizationId),
      this.students.portalStudents(organizationId, studentIds, true),
      this.academic.classTree(organizationId),
      this.academic.branches(organizationId),
      this.academic.academicYears(organizationId),
      this.examsOf(db, organizationId, studentIds, query),
      this.publicExams.ofStudents(db, organizationId, studentIds),
    ]);
    const person = new Map(people.map((p) => [p.id, p]));

    // Attendance needs a range: the chosen one, or from the first academic year until today.
    const firstDay = years.map((y) => iso(y.startsOn)).sort()[0];
    const from = query.from ?? firstDay ?? iso(new Date());
    const to = query.to ?? iso(new Date());
    const withAttendance = organization.enabledModules.includes('attendance') && from <= to;

    const reports = [];
    for (const id of studentIds) {
      const p = person.get(id);
      if (!p) continue;
      const placement = p.enrolments[0];
      const guardian =
        p.guardians?.find((g) => g.relation === 'FATHER') ??
        p.guardians?.find((g) => g.isPrimary) ??
        p.guardians?.[0];
      const attendance = withAttendance
        ? await this.attendance.forStudent(organizationId, id, from, to).catch(() => null)
        : null; // the marks matter most: a report without attendance is better than none
      reports.push({
        organizationName: organization.name,
        student: {
          id,
          fullName: [p.fullName, p.surname].filter(Boolean).join(' '),
          admissionNo: p.admissionNo,
          section: placement ? tree.label(placement.classId) : '',
          academicYear: years.find((y) => y.id === placement?.academicYearId)?.name ?? '',
          rollNo: placement?.rollNo ?? null,
          branch: branches.find((b) => b.id === p.branchId)?.name ?? '',
          parentName: guardian?.guardian.fullName ?? null,
        },
        period: { from: query.from ?? null, to: query.to ?? null },
        examTypes: byType(exams, id),
        publicExams: publicResults.get(id)!,
        attendance: attendance && attendance.days.length > 0 ? monthly(attendance) : null,
      });
    }
    return reports;
  }

  /**
   * The exams of the period in which any of these students has a mark, oldest first, each with
   * its class figures and of(studentId): that student's marks, ranks and total.
   */
  private async examsOf(
    db: Db,
    organizationId: string,
    studentIds: string[],
    query: ProgressReportQuery,
  ) {
    const rows = await db.exam.findMany({
      where: {
        organizationId,
        marks: { some: { studentId: { in: studentIds } } },
        ...(query.examTypeIds?.length && { examTypeId: { in: query.examTypeIds } }),
        startsOn: {
          ...(query.from && { gte: new Date(query.from) }),
          ...(query.to && { lte: new Date(query.to) }),
        },
      },
      orderBy: [{ startsOn: 'asc' }, { createdAt: 'asc' }],
      select: { id: true },
    });
    const exams = [];
    for (const { id } of rows) {
      // null: the caller has checked the permission at the students' branches.
      const ctx = await examContext(db, this.tenant, this.academic, organizationId, id, null);
      const {
        rows: results,
        examRank,
        subjectRanks,
      } = await computeResults(db, this.students, ctx);
      const byStudent = new Map(results.map((r) => [r.studentId, r]));
      const type = ctx.exam.examType;
      exams.push({
        id,
        name: ctx.exam.name,
        date: iso(ctx.exam.startsOn),
        type: { id: type.id, name: type.name, code: type.code, sortOrder: type.sortOrder },
        subjects: ctx.subjects.map((s) => ({
          subjectId: s.subjectId,
          code: s.code,
          name: s.name,
          maxMarks: s.maxMarks,
        })),
        classFigures: classFigures(results),
        of: (studentId: string) => {
          const r = byStudent.get(studentId);
          if (!r || r.cells.size === 0) return null;
          const attended = wrote(r.cells);
          return {
            marks: Object.fromEntries(r.cells),
            subjectRanks: subjectRanks.get(studentId) ?? {},
            total: r.total,
            maxTotal: r.maxTotal,
            percentage: r.percentage,
            result: r.result,
            // No rank for someone who missed the whole exam: it would only be "last".
            rank: attended ? (examRank.get(studentId) ?? null) : null,
            attended,
          };
        },
      });
    }
    return exams;
  }

  private async pages(
    db: Db,
    organizationId: string,
    reports: ProgressReport[],
  ): Promise<ProgressReportPage[]> {
    const { settings, logo } = await this.reportCards.look(db, organizationId);
    return reports.map((report) => ({ report, settings, logo }));
  }
}

type ExamOfStudents = Awaited<ReturnType<ProgressReportsService['examsOf']>>[number];

/** A student's exams grouped by type, each exam with the CPI up to it. */
function byType(exams: ExamOfStudents[], studentId: string) {
  const types = new Map<string, ExamOfStudents['type']>(exams.map((e) => [e.type.id, e.type]));
  return [...types.values()]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .flatMap((type) => {
      const mine = exams.flatMap((e) => {
        const own = e.type.id === type.id ? e.of(studentId) : null;
        return own ? [{ exam: e, own }] : [];
      });
      if (mine.length === 0) return [];
      const cpi = cpiSeries(mine.map((m) => m.own));
      // The subjects of all these exams, once each, that the student has a mark in.
      const subjects = new Map(
        mine.flatMap((m) =>
          m.exam.subjects
            .filter((s) => m.own.marks[s.subjectId])
            .map((s) => [s.subjectId, { subjectId: s.subjectId, code: s.code, name: s.name }]),
        ),
      );
      return [
        {
          type: { id: type.id, name: type.name, code: type.code },
          subjects: [...subjects.values()],
          exams: mine.map(({ exam, own }, i) => ({
            id: exam.id,
            name: exam.name,
            date: exam.date,
            ...own,
            cpi: cpi[i],
            classFigures: exam.classFigures,
          })),
          cpi: cpi[cpi.length - 1],
          averageRank: average(mine.map((m) => m.own.rank)),
        },
      ];
    });
}

/**
 * The CPI after each exam: the average percentage of the exams so far (oldest first). An exam
 * counts when all its marks are in and its total isn't 0, so one the student missed doesn't lower
 * the CPI. null until the first exam that counts.
 */
export function cpiSeries(
  exams: { total: number; percentage: number | null; result: string }[],
): (number | null)[] {
  let sum = 0;
  let count = 0;
  return exams.map((e) => {
    if (e.percentage !== null && e.total !== 0 && e.result !== 'INCOMPLETE') {
      sum += e.percentage;
      count++;
    }
    return count > 0 ? Math.round((sum / count) * 100) / 100 : null;
  });
}

/** Attendance per month, oldest first, and the totals. A half day counts as half present. */
export function monthly(attendance: StudentAttendance) {
  const months = new Map<string, { marked: number; present: number; absent: number }>();
  for (const day of attendance.days) {
    const month = day.date.slice(0, 7);
    if (!months.has(month)) months.set(month, { marked: 0, present: 0, absent: 0 });
    const m = months.get(month)!;
    m.marked++;
    if (day.status === 'PRESENT' || day.status === 'LATE') m.present++;
    else if (day.status === 'HALF_DAY') {
      m.present += 0.5;
      m.absent += 0.5;
    } else if (day.status === 'ABSENT') m.absent++;
    // ON_LEAVE: neither, as in the attendance percentage (ADR-0039).
  }
  const rows = [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, m]) => ({ month, ...m }));
  const sum = (key: 'marked' | 'present' | 'absent') => rows.reduce((n, r) => n + r[key], 0);
  return {
    months: rows,
    marked: sum('marked'),
    present: sum('present'),
    absent: sum('absent'),
    percentage: attendance.percentage,
  };
}

export type ProgressReport = Awaited<ReturnType<ProgressReportsService['reportsOf']>>[number];

const safe = (name: string) => name.replace(/[^\w.\- ()]/g, '_').slice(0, 150);
