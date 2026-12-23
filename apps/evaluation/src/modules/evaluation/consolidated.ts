/**
 * THE CONSOLIDATED RESULT (ADR-0043): several exams of the year on one report card, each with a
 * weight, e.g. FA1 10 % + FA2 10 % + SA1 30 % + annual exam 50 %.
 *
 *   A subject's mark    the weighted average of its percentages, so out of 100. ABSENT counts as
 *                       0 %. EXEMPT, and an exam that doesn't have the subject, are left out and
 *                       the other weights grow to fill the gap.
 *   Pass or fail        the exam's own pass marks as a percentage (35 of 100, 18 of 50 = 36 %);
 *                       a subject only the other exams have uses the latest of them.
 *   INCOMPLETE          as long as one expected mark is missing.
 *   Grades, GPA, ranks  as for one exam, with the exam's grading scheme, over its students.
 *
 * With a period (from / to), only the exams that start in it count; their weights are scaled.
 */
import { BadRequestException } from '@nestjs/common';
import type { AcademicClient } from '@app/common/clients/academic.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import type { TenantClient } from '@app/common/clients/tenant.client';
import type { Db } from '../../prisma/prisma.service';
import { examContext, type ExamSubjectInfo } from './exams.service';
import { gradesOf } from './grading';
import {
  computeResults,
  rank,
  ranksPerSection,
  resultOf,
  type Cell,
  type ExamContext,
} from './marks.service';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const round = (n: number) => Math.round(n * 100) / 100;

type Results = Awaited<ReturnType<typeof computeResults>>;

/** One of the exams on the card, with its results by student. */
interface ConsolidatedPart {
  id: string;
  name: string;
  startsOn: string;
  weight: number;
  subjects: Map<string, ExamSubjectInfo>;
  rows: Map<string, Results['rows'][number]>;
}

export async function consolidatedResults(
  db: Db,
  clients: { students: StudentsClient; tenant: TenantClient; academic: AcademicClient },
  ctx: ExamContext,
  period: { from?: string; to?: string } = {},
) {
  if (ctx.ownWeight === null) {
    throw new BadRequestException(
      'This exam has no consolidated report card: choose its exams and weights on Edit exam',
    );
  }
  const own = await computeResults(db, clients.students, ctx);
  const exams: ConsolidatedPart[] = [];
  for (const e of [
    ...ctx.consolidatedExams,
    {
      id: ctx.exam.id,
      name: ctx.exam.name,
      startsOn: iso(ctx.exam.startsOn),
      weight: ctx.ownWeight,
    },
  ]) {
    if ((period.from && e.startsOn < period.from) || (period.to && e.startsOn > period.to))
      continue;
    // null: the caller has checked the permission at the students' branches.
    const results =
      e.id === ctx.exam.id
        ? own
        : await computeResults(
            db,
            clients.students,
            await examContext(
              db,
              clients.tenant,
              clients.academic,
              ctx.exam.organizationId,
              e.id,
              null,
            ),
          );
    exams.push({
      id: e.id,
      name: e.name,
      startsOn: e.startsOn,
      weight: e.weight,
      subjects: new Map(results.subjects.map((s) => [s.subjectId, s])),
      rows: new Map(results.rows.map((r) => [r.studentId, r])),
    });
  }
  if (exams.length === 0)
    throw new BadRequestException('None of the exams of this report card is in that period');
  exams.sort((a, b) => a.startsOn.localeCompare(b.startsOn));

  // The exam's own subjects first, then those only the other exams have (the latest one's rule).
  const papers = new Map<string, ExamSubjectInfo>(own.subjects.map((s) => [s.subjectId, s]));
  for (const e of [...exams].reverse())
    for (const [id, s] of e.subjects) if (!papers.has(id)) papers.set(id, s);
  const subjects = [...papers.values()].map((s) => ({
    ...s,
    passMarks: s.passMarks === null ? null : round((s.passMarks / s.maxMarks) * 100),
    maxMarks: 100,
  }));

  const rows = own.rows.map((student) => {
    const inExams = exams.map((e) => ({ ...e, row: e.rows.get(student.studentId) }));
    /** The exams that expect a mark of this student in the subject. */
    const examsWith = (subjectId: string) =>
      inExams.filter(
        (e) =>
          e.subjects.has(subjectId) &&
          (e.row ? e.row.subjectIds.includes(subjectId) : student.subjectIds.includes(subjectId)),
      );
    const theirs = subjects.filter((s) => examsWith(s.subjectId).length > 0);
    const cells = new Map<string, Cell>();
    for (const s of theirs) {
      const cell = weighted(
        examsWith(s.subjectId).map((e) => ({
          weight: e.weight,
          maxMarks: e.subjects.get(s.subjectId)!.maxMarks,
          cell: e.row?.cells.get(s.subjectId),
        })),
      );
      if (cell) cells.set(s.subjectId, cell);
    }
    const result = resultOf(theirs, cells);
    return {
      ...student,
      cells,
      subjectIds: theirs.map((s) => s.subjectId),
      ...result,
      ...gradesOf(ctx.scheme, theirs, cells, result.complete ? result.percentage : null),
      /** The marks behind the total: exam id -> subject id -> mark. */
      byExam: new Map(inExams.map((e) => [e.id, e.row?.cells ?? new Map<string, Cell>()])),
    };
  });
  const complete = rows.filter((r) => r.complete);
  return {
    exams,
    subjects,
    rows,
    examRank: rank(complete),
    sectionRank: ranksPerSection(ctx.sections, complete),
  };
}

/** One subject over several exams, as a mark out of 100; undefined while a mark is missing. */
export function weighted(
  parts: { weight: number; maxMarks: number; cell: Cell | undefined }[],
): Cell | undefined {
  if (parts.some((p) => !p.cell)) return undefined;
  const counted = parts.filter((p) => p.cell!.status !== 'EXEMPT');
  if (counted.length === 0) return { status: 'EXEMPT', marks: null };
  if (counted.every((p) => p.cell!.status === 'ABSENT')) return { status: 'ABSENT', marks: null };
  const weights = counted.reduce((n, p) => n + p.weight, 0);
  const sum = counted.reduce(
    (n, p) => n + (p.weight * (p.cell!.marks ?? 0)) / (p.cell!.maxMarks ?? p.maxMarks),
    0,
  );
  return { status: 'PRESENT', marks: round((sum / weights) * 100) };
}
