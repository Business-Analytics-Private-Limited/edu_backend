/**
 * EXAMS MADE OF OTHER EXAMS (ADR-0043). An exam can take in other exams of its academic year:
 *
 *   INTERNAL       its marks are added to this exam's marks, subject by subject. Theory 80 (this
 *                  exam) + internal 20 = 100. Several internal exams are all added. Every screen,
 *                  rank and report card of this exam then uses the total: addInternalMarks().
 *   CONSOLIDATED   it counts with a weight in this exam's consolidated report card. This exam
 *                  takes the rest of 100 %: FA1 10, FA2 10, SA1 30, so the annual exam 50
 *                  (consolidated.ts).
 *
 * Rules, checked by partRows() when an exam is saved:
 *   - a part is another exam of the same organization and academic year that the user may see,
 *     and covers every section of this exam;
 *   - a part has no internal or consolidated exams of its own when it is INTERNAL, and no
 *     consolidated ones otherwise (no chains);
 *   - weights are above 0 and leave something for the exam itself;
 *   - the organization's type uses the report (report-types.ts).
 * A locked exam's result can't move: an exam is locked only after its parts, and a part can't be
 * unlocked while the exam is locked (ExamsService.setStatus).
 *
 * Added marks, for one student and subject:
 *   - a part without a mark yet: no total, the student is INCOMPLETE;
 *   - ABSENT in a part counts as 0 there; ABSENT in every part is ABSENT;
 *   - EXEMPT in a part leaves that part out (its maximum too); EXEMPT in every part is EXEMPT;
 *   - each part has its own pass marks: below them (or absent) in any part fails the subject.
 */
import { BadRequestException } from '@nestjs/common';
import type { ExamPartKind } from '@eduplatform/prisma-evaluation';
import type { ClassTree } from '@app/common/academic/class-tree';
import type { CurrentUser } from '@app/common/current-user';
import type { OrganizationType } from '@app/common/organization-types';
import { sectionLevel } from '@app/common/organization-types';
import type { Db } from '../../prisma/prisma.service';
import { sectionsOf, type ExamSection } from './exam-scope';
import { mayView, type ExamSubjectInfo } from './exams.service';
import type { Cell, ExamContext } from './marks.service';
import { assertReport } from './report-types';

/** An exam taken in by another one, as the API shows it. */
export interface ExamPartInfo {
  id: string;
  name: string;
  examType: { name: string; code: string };
  startsOn: string;
  endsOn: string;
  status: 'OPEN' | 'LOCKED';
}

/** What to read with an exam to describe its parts (see partsOf). */
export const PARTS_INCLUDE = {
  parts: {
    include: { partExam: { include: { examType: { select: { name: true, code: true } } } } },
  },
} as const;

type PartRow = {
  kind: ExamPartKind;
  weight: unknown;
  partExam: {
    id: string;
    name: string;
    examType: { name: string; code: string };
    startsOn: Date;
    endsOn: Date;
    status: 'OPEN' | 'LOCKED';
  };
};

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** An exam's internal and consolidated exams, oldest first, and the weight left for itself. */
export function partsOf(rows: PartRow[]) {
  const info = ({ partExam: e }: PartRow): ExamPartInfo => ({
    id: e.id,
    name: e.name,
    examType: { name: e.examType.name, code: e.examType.code },
    startsOn: iso(e.startsOn),
    endsOn: iso(e.endsOn),
    status: e.status,
  });
  const sorted = [...rows].sort(
    (a, b) =>
      a.partExam.startsOn.getTime() - b.partExam.startsOn.getTime() ||
      a.partExam.name.localeCompare(b.partExam.name),
  );
  const consolidatedExams = sorted
    .filter((r) => r.kind === 'CONSOLIDATED')
    .map((r) => ({ ...info(r), weight: Number(r.weight) }));
  return {
    internalExams: sorted.filter((r) => r.kind === 'INTERNAL').map(info),
    consolidatedExams,
    /** This exam's own share of its consolidated report card; null = it has none. */
    ownWeight: consolidatedExams.length
      ? round(100 - consolidatedExams.reduce((n, e) => n + e.weight, 0))
      : null,
  };
}

/** Checks the internal and consolidated exams of an exam being saved; returns the rows to write. */
export async function partRows(
  db: Db,
  exam: {
    /** null = a new exam. */
    id: string | null;
    organizationId: string;
    organizationType: OrganizationType;
    academicYearId: string;
    sections: ExamSection[];
  },
  tree: ClassTree,
  wanted: { internalExamIds: string[]; consolidatedExams: { examId: string; weight: number }[] },
  actor: CurrentUser,
) {
  const { organizationId, organizationType: type } = exam;
  if (wanted.internalExamIds.length > 0) assertReport(type, 'internalExams');
  if (wanted.consolidatedExams.length > 0) assertReport(type, 'consolidated');
  const rows = [
    ...wanted.internalExamIds.map((id) => ({
      partExamId: id,
      kind: 'INTERNAL' as const,
      weight: null,
    })),
    ...wanted.consolidatedExams.map((e) => ({
      partExamId: e.examId,
      kind: 'CONSOLIDATED' as const,
      weight: e.weight,
    })),
  ];
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.partExamId);
  if (new Set(ids).size !== ids.length)
    throw new BadRequestException('An exam is chosen twice as an internal or consolidated exam');
  if (exam.id && ids.includes(exam.id))
    throw new BadRequestException('An exam can not be a part of itself');
  const weights = wanted.consolidatedExams.reduce((n, e) => n + e.weight, 0);
  if (weights >= 100)
    throw new BadRequestException(
      `The weights add up to ${round(weights)} %: leave something for this exam itself (below 100 %)`,
    );

  const found = await db.exam.findMany({
    where: { organizationId, id: { in: ids } },
    include: { parts: true },
  });
  const byId = new Map(found.map((e) => [e.id, e]));
  for (const row of rows) {
    const part = byId.get(row.partExamId);
    if (!part || !mayView(actor, part))
      throw new BadRequestException('An internal or consolidated exam was not found');
    if (part.academicYearId !== exam.academicYearId)
      throw new BadRequestException(`"${part.name}" is in another academic year`);
    const chained = part.parts.some((p) => row.kind === 'INTERNAL' || p.kind === 'CONSOLIDATED');
    if (chained)
      throw new BadRequestException(`"${part.name}" is itself made of other exams: choose those`);
    const covered = new Set(sectionsOf(tree, part, sectionLevel(type)).map((s) => s.id));
    const missing = exam.sections.find((s) => !covered.has(s.id));
    if (missing)
      throw new BadRequestException(`"${part.name}" is not for ${missing.label}, this exam is`);
  }
  // The other way round: an exam that is a part of another one takes in no exams of that kind.
  if (exam.id) {
    const uses = await db.examPart.findMany({
      where: { organizationId, partExamId: exam.id },
      include: { exam: { select: { name: true } } },
    });
    const chain = uses.find(
      (u) => u.kind === 'INTERNAL' || rows.some((r) => r.kind === 'CONSOLIDATED'),
    );
    if (chain)
      throw new BadRequestException(
        `This exam is a part of "${chain.exam.name}", so it can't be made of other exams`,
      );
  }
  return rows.map((r) => ({ organizationId, ...r }));
}

/** One student's marks in one subject before they are added (for the report card's columns). */
export interface SplitMarks {
  external: Cell | undefined;
  /** The internal exams together; undefined while one of their marks is missing. */
  internal: Cell | undefined;
}

/**
 * The exam's subjects and marks with its internal exams added (see the top). Without internal
 * exams everything comes back as it is.
 *   subjects   maximum and pass marks added up
 *   cells      student id -> subject id -> the total
 *   split      student id -> subject id -> the two parts
 */
export async function addInternalMarks(
  db: Db,
  ctx: ExamContext,
  external: Map<string, Map<string, Cell>>,
  studentIds: string[],
) {
  const split = new Map<string, Map<string, SplitMarks>>();
  const ids = ctx.internalExams.map((e) => e.id);
  if (ids.length === 0) return { subjects: ctx.subjects, cells: external, split };

  const [papers, marks] = await Promise.all([
    db.examSubject.findMany({ where: { examId: { in: ids } } }),
    db.examMark.findMany({ where: { examId: { in: ids }, studentId: { in: studentIds } } }),
  ]);
  const papersOf = (subjectId: string) =>
    papers
      .filter((p) => p.subjectId === subjectId)
      .map((p) => ({
        id: p.id,
        maxMarks: Number(p.maxMarks),
        passMarks: p.passMarks === null ? null : Number(p.passMarks),
      }));
  const markOf = new Map<string, Cell>(
    marks.map((m) => [
      `${m.examSubjectId}|${m.studentId}`,
      { status: m.status, marks: m.marks === null ? null : Number(m.marks) },
    ]),
  );

  const subjects: ExamSubjectInfo[] = ctx.subjects.map((s) => {
    const all = [s, ...papersOf(s.subjectId)];
    return {
      ...s,
      maxMarks: round(all.reduce((n, p) => n + p.maxMarks, 0)),
      passMarks: all.every((p) => p.passMarks === null)
        ? null
        : round(all.reduce((n, p) => n + (p.passMarks ?? 0), 0)),
    };
  });
  const cells = new Map<string, Map<string, Cell>>();
  for (const studentId of studentIds) {
    const totals = new Map<string, Cell>();
    const parts = new Map<string, SplitMarks>();
    for (const s of ctx.subjects) {
      const own = { cell: external.get(studentId)?.get(s.subjectId), ...s };
      const internal = papersOf(s.subjectId).map((p) => ({
        cell: markOf.get(`${p.id}|${studentId}`),
        ...p,
      }));
      if (internal.length > 0) {
        parts.set(s.subjectId, { external: own.cell, internal: addCells(internal) });
      }
      const total = internal.length > 0 ? addCells([own, ...internal]) : own.cell;
      if (total) totals.set(s.subjectId, total);
    }
    cells.set(studentId, totals);
    split.set(studentId, parts);
  }
  return { subjects, cells, split };
}

/** Marks of one subject in several exams, added; undefined while one is missing. */
export function addCells(
  parts: { cell: Cell | undefined; maxMarks: number; passMarks: number | null }[],
): Cell | undefined {
  if (parts.some((p) => !p.cell)) return undefined;
  const counted = parts.filter((p) => p.cell!.status !== 'EXEMPT');
  if (counted.length === 0) return { status: 'EXEMPT', marks: null };
  const maxMarks = round(counted.reduce((n, p) => n + p.maxMarks, 0));
  const failed = counted.some(
    (p) =>
      p.passMarks !== null && (p.cell!.status === 'ABSENT' || (p.cell!.marks ?? 0) < p.passMarks),
  );
  if (counted.every((p) => p.cell!.status === 'ABSENT'))
    return { status: 'ABSENT', marks: null, maxMarks, failed };
  const marks = round(counted.reduce((n, p) => n + (p.cell!.marks ?? 0), 0));
  return { status: 'PRESENT', marks, maxMarks, failed };
}

const round = (n: number) => Math.round(n * 100) / 100;
