/**
 * PUBLIC EXAMS (ADR-0042): board exams (Jr / Sr Inter IPE, betterment) and entrance exams (JEE,
 * EAMCET, NEET). The college doesn't hold them; it keeps each student's official result.
 *
 *   - types: the exams results are kept of, each with its papers and maximums, for the whole
 *     organization ("evaluation.settings.update"). usual() adds the +2 ones in one step;
 *   - upload: a sheet of results of one exam and year, keyed by admission number. Check first
 *     (dryRun), then save: valid rows are saved, the others come back with their reasons. A
 *     student's result is kept once per exam and year, so uploading again replaces it;
 *   - results: the list, and ofStudents() for the report card, with the overall percentage.
 *
 * The section and branch are the student's own in that academic year, not typed on the form.
 * Permissions at that branch: evaluation.marks.view (see), .import (upload and delete).
 */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@eduplatform/prisma-evaluation';
import { AuditService } from '@app/common/audit/audit.service';
import { AcademicClient } from '@app/common/clients/academic.client';
import { StudentsClient } from '@app/common/clients/students.client';
import { TenantClient } from '@app/common/clients/tenant.client';
import type { CurrentUser } from '@app/common/current-user';
import { sectionLevel } from '@app/common/organization-types';
import { paginated, toSkipTake } from '@app/common/pagination';
import { assertCan, can, canSomewhere, reachOf } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import {
  CreatePublicExamTypeDto,
  PublicExamPaperDto,
  PublicExamResultsQuery,
  UpdatePublicExamTypeDto,
  UploadPublicResultsDto,
} from './dto/public-exams.dto';
import { IGNORED_HEADINGS, squash } from './marks.service';
import {
  cellText,
  overallOf,
  readHeading,
  readNumber,
  readPaperMark,
  totalsOf,
  USUAL_PUBLIC_EXAMS,
  type Paper,
  type SheetField,
} from './public-exam-rules';

const WHOLE_ORGANIZATION = {};
const WITH_MARKS = {
  type: true,
  marks: { include: { paper: true } },
} satisfies Prisma.PublicExamResultInclude;
type ResultRow = Prisma.PublicExamResultGetPayload<{ include: typeof WITH_MARKS }>;

const num = (d: unknown) => (d === null || d === undefined ? null : Number(d));

@Injectable()
export class PublicExamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly tenant: TenantClient,
    private readonly academic: AcademicClient,
    private readonly students: StudentsClient,
  ) {}

  // --- types ---------------------------------------------------------------------------------------

  listTypes(organizationId: string) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const types = await db.publicExamType.findMany({
        where: { organizationId },
        include: {
          papers: { orderBy: { sortOrder: 'asc' } },
          _count: { select: { results: true } },
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      });
      return types.map(({ _count, papers, ...t }) => ({
        ...t,
        resultCount: _count.results,
        papers: papers.map(toPaper),
      }));
    });
  }

  createType(organizationId: string, dto: CreatePublicExamTypeDto, actor: CurrentUser) {
    assertCan(actor, 'evaluation.settings.update', WHOLE_ORGANIZATION);
    return this.prisma.forOrganization(organizationId, (db) =>
      this.addType(db, organizationId, dto, actor),
    );
  }

  /** Adds the usual +2 public exams that the organization doesn't have yet (by code or name). */
  addUsual(organizationId: string, actor: CurrentUser) {
    assertCan(actor, 'evaluation.settings.update', WHOLE_ORGANIZATION);
    return this.prisma.forOrganization(organizationId, async (db) => {
      const have = await db.publicExamType.findMany({ where: { organizationId } });
      const taken = new Set(have.flatMap((t) => [squash(t.code), squash(t.name)]));
      const added: string[] = [];
      for (const usual of USUAL_PUBLIC_EXAMS) {
        if (taken.has(squash(usual.code)) || taken.has(squash(usual.name))) continue;
        const papers = usual.papers.map(([code, name, maxMarks]) => ({ code, name, maxMarks }));
        await this.addType(db, organizationId, { ...usual, papers }, actor, have.length);
        added.push(usual.name);
      }
      return { added };
    });
  }

  updateType(organizationId: string, id: string, dto: UpdatePublicExamTypeDto, actor: CurrentUser) {
    assertCan(actor, 'evaluation.settings.update', WHOLE_ORGANIZATION);
    return this.prisma.forOrganization(organizationId, async (db) => {
      await this.findType(db, organizationId, id);
      await db.publicExamType.update({
        where: { id },
        data: { name: dto.name?.trim(), stage: dto.stage, isActive: dto.isActive },
      });
      if (dto.papers) await this.savePapers(db, organizationId, id, dto.papers);
      await this.audit.log(db, actor, {
        action: 'update',
        entity: 'public_exam_type',
        entityId: id,
        details: { ...dto, papers: dto.papers?.map((p) => `${p.code} ${p.maxMarks}`) },
      });
      return { id };
    });
  }

  deleteType(organizationId: string, id: string, actor: CurrentUser) {
    assertCan(actor, 'evaluation.settings.update', WHOLE_ORGANIZATION);
    return this.prisma.forOrganization(organizationId, async (db) => {
      const type = await this.findType(db, organizationId, id);
      const used = await db.publicExamResult.count({ where: { typeId: id } });
      if (used > 0) {
        throw new BadRequestException(
          `"${type.name}" has ${used} result(s): switch it off instead of deleting it`,
        );
      }
      await db.publicExamType.delete({ where: { id } });
      await this.audit.log(db, actor, {
        action: 'delete',
        entity: 'public_exam_type',
        entityId: id,
        details: { name: type.name },
      });
      return { deleted: true };
    });
  }

  // --- results -------------------------------------------------------------------------------------

  /** Results page by page, newest year's uploads first, at the branches the user may see. */
  async list(organizationId: string, query: PublicExamResultsQuery, actor: CurrentUser) {
    if (query.branchId) assertCan(actor, 'evaluation.marks.view', { branchId: query.branchId });
    const reach = reachOf(actor, 'evaluation.marks.view');
    const search = query.search?.trim();
    const byNumber = search
      ? await this.students.byAdmissionNos(organizationId, [search], true)
      : [];
    const where: Prisma.PublicExamResultWhereInput = {
      organizationId,
      academicYearId: query.academicYearId,
      typeId: query.typeId,
      branchId: query.branchId ?? (reach.everywhere ? undefined : { in: reach.branchIds }),
      ...(search && {
        OR: [
          { hallTicket: { contains: search, mode: 'insensitive' as const } },
          { studentId: { in: byNumber.map((s) => s.id) } },
        ],
      }),
    };
    const [total, rows] = await this.prisma.forOrganization(organizationId, async (db) => [
      await db.publicExamResult.count({ where }),
      await db.publicExamResult.findMany({
        where,
        include: WITH_MARKS,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...toSkipTake(query),
      }),
    ]);
    const [people, branches, years, tree] = await Promise.all([
      this.students.many(
        organizationId,
        rows.map((r) => r.studentId),
      ),
      this.academic.branches(organizationId),
      this.academic.academicYears(organizationId),
      this.academic.classTree(organizationId),
    ]);
    const person = new Map(people.map((p) => [p.id, p]));
    const items = rows.map((r) => ({
      ...toResult(r),
      student: {
        id: r.studentId,
        fullName: person.get(r.studentId)?.fullName ?? 'Deleted student',
        admissionNo: person.get(r.studentId)?.admissionNo ?? '',
      },
      academicYear: years.find((y) => y.id === r.academicYearId)?.name ?? '',
      branch: {
        id: r.branchId,
        name: branches.find((b) => b.id === r.branchId)?.name ?? '',
      },
      section: tree.label(r.classId),
      createdAt: r.createdAt,
    }));
    return paginated(items, total, query);
  }

  deleteResult(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const result = await db.publicExamResult.findFirst({
        where: { id, organizationId },
        include: { type: true },
      });
      if (!result || !can(actor, 'evaluation.marks.view', { branchId: result.branchId }))
        throw new NotFoundException('Result not found');
      assertCan(actor, 'evaluation.marks.import', { branchId: result.branchId });
      await db.publicExamResult.delete({ where: { id } });
      await this.audit.log(db, actor, {
        action: 'delete',
        entity: 'public_exam_result',
        entityId: id,
        branchId: result.branchId,
        details: { exam: result.type.name, studentId: result.studentId, total: num(result.total) },
      });
      return { deleted: true };
    });
  }

  /** Checks a sheet of results (dryRun) or saves its valid rows. */
  upload(organizationId: string, dto: UploadPublicResultsDto, actor: CurrentUser) {
    if (!canSomewhere(actor, 'evaluation.marks.import'))
      assertCan(actor, 'evaluation.marks.import', WHOLE_ORGANIZATION);
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        const type = await this.findType(db, organizationId, dto.typeId);
        if (!type.isActive) throw new BadRequestException(`"${type.name}" is switched off`);
        const papers = type.papers.map(toPaper);

        // 1. What each column is.
        const headings = [...new Set(dto.rows.flatMap((r) => Object.keys(r)))];
        const fieldOf = new Map<SheetField, string>();
        const paperOf = new Map<string, Paper>();
        const unknownColumns: string[] = [];
        for (const h of headings) {
          const meaning = readHeading(h, papers);
          if (!meaning) {
            if (!IGNORED_HEADINGS.has(squash(h))) unknownColumns.push(h);
          } else if ('paper' in meaning) {
            if ([...paperOf.values()].includes(meaning.paper))
              throw new BadRequestException(`Two columns are for ${meaning.paper.name}`);
            paperOf.set(h, meaning.paper);
          } else {
            if (fieldOf.has(meaning.field))
              throw new BadRequestException(
                `"${fieldOf.get(meaning.field)}" and "${h}" mean the same: keep one`,
              );
            fieldOf.set(meaning.field, h);
          }
        }
        if (!fieldOf.has('admissionNo'))
          throw new BadRequestException('The file needs an admission number column (admissionNo)');
        if (paperOf.size === 0 && !fieldOf.has('total') && !fieldOf.has('rank'))
          throw new BadRequestException(
            `No column matches a paper of ${type.name} (expected ${papers.map((p) => p.code).join(', ')})`,
          );

        // 2. Each row: who it is, may we, and its values.
        const placed = await this.placedInYear(organizationId, dto.academicYearId);
        const seen = new Set<string>();
        const excluded: { row: number; admissionNo: string | null; reasons: string[] }[] = [];
        const ready: { student: Placed; data: ReturnType<typeof readRow> }[] = [];
        dto.rows.forEach((values, index) => {
          const admissionNo = cellText(values[fieldOf.get('admissionNo')!]);
          const key = admissionNo.toUpperCase();
          const student = placed.get(key);
          const reasons: string[] = [];
          if (!admissionNo) reasons.push('admission number is empty');
          else if (seen.has(key))
            reasons.push('this admission number is already in an earlier row');
          else if (!student)
            reasons.push('no student with this admission number was in a section in that year');
          else if (!can(actor, 'evaluation.marks.import', { branchId: student.branchId }))
            reasons.push("your roles don't allow uploading results at this student's branch");
          seen.add(key);
          const data = readRow(values, fieldOf, paperOf, type.stage);
          reasons.push(...data.problems);
          if (reasons.length === 0 && data.marks.length === 0 && data.fields.total === null) {
            if (data.fields.rank === null) reasons.push('no marks, total or rank in this row');
          }
          if (reasons.length > 0)
            excluded.push({ row: index + 2, admissionNo: admissionNo || null, reasons });
          else ready.push({ student: student!, data });
        });

        const summary = {
          totalRows: dto.rows.length,
          readyRows: ready.length,
          excluded,
          papers: [...paperOf.values()].map((p) => p.name),
          unknownColumns,
        };
        if (dto.dryRun) return { ...summary, saved: 0, replaced: 0 };

        // 3. Save: a result that is already there is replaced whole.
        const old = await db.publicExamResult.deleteMany({
          where: {
            organizationId,
            typeId: type.id,
            academicYearId: dto.academicYearId,
            studentId: { in: ready.map((r) => r.student.studentId) },
          },
        });
        for (const { student, data } of ready) {
          await db.publicExamResult.create({
            data: {
              organizationId,
              typeId: type.id,
              academicYearId: dto.academicYearId,
              studentId: student.studentId,
              classId: student.classId,
              branchId: student.branchId,
              ...data.fields,
              enteredBy: actor.id,
              marks: {
                create: data.marks.map((m) => ({
                  organizationId,
                  paperId: m.paper.id,
                  marks: m.marks,
                })),
              },
            },
          });
        }
        await this.audit.log(db, actor, {
          action: 'upload results',
          entity: 'public_exam_type',
          entityId: type.id,
          details: {
            exam: type.name,
            academicYearId: dto.academicYearId,
            file: dto.fileName,
            saved: ready.length,
            replaced: old.count,
            excluded: excluded.length,
          },
        });
        return { ...summary, saved: ready.length, replaced: old.count };
      },
      { timeoutMs: 120_000 },
    );
  }

  /** Every public exam result of some students (the report card), with the overall percentage. */
  async ofStudents(db: Db, organizationId: string, studentIds: string[]) {
    const rows = await db.publicExamResult.findMany({
      where: { organizationId, studentId: { in: studentIds } },
      include: WITH_MARKS,
      orderBy: [{ type: { sortOrder: 'asc' } }, { createdAt: 'asc' }],
    });
    const byStudent = new Map<
      string,
      { results: ReturnType<typeof toResult>[]; overall: ReturnType<typeof overallOf> }
    >();
    for (const id of studentIds) {
      const results = rows.filter((r) => r.studentId === id).map(toResult);
      byStudent.set(id, {
        results,
        overall: overallOf(results.map((r) => ({ ...r, stage: r.type.stage }))),
      });
    }
    return byStudent;
  }

  // --- helpers -------------------------------------------------------------------------------------

  private async addType(
    db: Db,
    organizationId: string,
    dto: CreatePublicExamTypeDto,
    actor: CurrentUser,
    sortOrder?: number,
  ) {
    const type = await db.publicExamType.create({
      data: {
        organizationId,
        name: dto.name.trim(),
        code: dto.code.trim().toUpperCase(),
        stage: dto.stage,
        sortOrder: sortOrder ?? (await db.publicExamType.count({ where: { organizationId } })),
      },
    });
    await this.savePapers(db, organizationId, type.id, dto.papers);
    await this.audit.log(db, actor, {
      action: 'create',
      entity: 'public_exam_type',
      entityId: type.id,
      details: { name: type.name, papers: dto.papers.map((p) => `${p.code} ${p.maxMarks}`) },
    });
    return { id: type.id };
  }

  /** Replaces the papers, matched by code; a paper that has marks stays, with room for them. */
  private async savePapers(
    db: Db,
    organizationId: string,
    typeId: string,
    papers: PublicExamPaperDto[],
  ) {
    const wanted = papers.map((p) => ({ ...p, code: p.code.trim().toUpperCase() }));
    for (const part of ['code', 'name'] as const) {
      if (new Set(wanted.map((p) => squash(p[part]))).size !== wanted.length)
        throw new BadRequestException(`Two papers have the same ${part}`);
    }
    const current = await db.publicExamPaper.findMany({
      where: { typeId },
      include: { marks: { orderBy: { marks: { sort: 'desc', nulls: 'last' } }, take: 1 } },
    });
    for (const old of current) {
      const kept = wanted.find((p) => p.code === old.code);
      const highest = old.marks[0];
      if (!kept) {
        if (highest) throw new BadRequestException(`${old.name} has marks, so it can't be removed`);
        await db.publicExamPaper.delete({ where: { id: old.id } });
      } else if (highest && Number(highest.marks) > kept.maxMarks) {
        throw new BadRequestException(
          `${old.name} already has a mark of ${Number(highest.marks)}: the maximum can't be lower`,
        );
      }
    }
    for (const [sortOrder, p] of wanted.entries()) {
      const old = current.find((c) => c.code === p.code);
      const data = { code: p.code, name: p.name.trim(), maxMarks: p.maxMarks, sortOrder };
      if (old) await db.publicExamPaper.update({ where: { id: old.id }, data });
      else await db.publicExamPaper.create({ data: { organizationId, typeId, ...data } });
    }
  }

  private async findType(db: Db, organizationId: string, id: string) {
    const type = await db.publicExamType.findFirst({
      where: { id, organizationId },
      include: { papers: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!type) throw new NotFoundException('Public exam not found');
    return type;
  }

  /** Admission number (upper case) -> the student's latest section in the academic year. */
  private async placedInYear(organizationId: string, academicYearId: string) {
    const [year, tree, organization] = await Promise.all([
      this.academic.academicYear(organizationId, academicYearId),
      this.academic.classTree(organizationId),
      this.tenant.organization(organizationId),
    ]);
    if (!year) throw new BadRequestException('Academic year not found');
    const level = sectionLevel(organization.type);
    const placements = await this.students.placementsDuring(
      organizationId,
      academicYearId,
      // Closed sections too: results come after the year has ended.
      tree.classes.filter((c) => c.level === level && c.branchId).map((c) => c.id),
      year.startsOn,
      year.endsOn,
    );
    // Oldest first, so the latest placement stays.
    return new Map(placements.map((p) => [p.admissionNo.toUpperCase(), p]));
  }
}

type Placed = { studentId: string; classId: string; branchId: string };

/** One row of the sheet: its marks and fields, or the problems with them. */
function readRow(
  values: Record<string, unknown>,
  fieldOf: Map<SheetField, string>,
  paperOf: Map<string, Paper>,
  stage: ResultRow['type']['stage'],
) {
  const problems: string[] = [];
  const attempt = <T>(read: () => T, otherwise: T): T => {
    try {
      return read();
    } catch (error) {
      problems.push((error as Error).message);
      return otherwise;
    }
  };
  const raw = (field: SheetField) => (fieldOf.has(field) ? values[fieldOf.get(field)!] : '');
  const text = (field: SheetField, max: number) => cellText(raw(field)).slice(0, max) || null;
  const whole = (field: SheetField, label: string) =>
    attempt(() => {
      const n = readNumber(raw(field), label, 99_999_999, 1);
      if (n !== null && !Number.isInteger(n))
        throw new Error(`${label} ${n} is not a whole number`);
      return n;
    }, null);

  const marks: { paper: Paper; marks: number | null }[] = [];
  for (const [heading, paper] of paperOf) {
    const mark = attempt(() => readPaperMark(values[heading], paper, stage), undefined);
    if (mark !== undefined) marks.push({ paper, marks: mark });
  }
  const lowest = stage === 'ENTRANCE' ? -9999 : 0;
  const sheet = {
    total: attempt(() => readNumber(raw('total'), 'Total', 9999, lowest), null),
    maxTotal: attempt(() => readNumber(raw('maxTotal'), 'Maximum', 9999, 1), null),
    percentage: attempt(() => readNumber(raw('percentage'), 'Percentage', 100, -100), null),
  };
  const totals = totalsOf(marks, sheet);
  if (totals.total !== null && totals.maxTotal !== null && totals.total > totals.maxTotal)
    problems.push(`total ${totals.total} is above the maximum of ${totals.maxTotal}`);
  return {
    problems,
    marks,
    fields: {
      ...totals,
      hallTicket: text('hallTicket', 40),
      applicationNo: text('applicationNo', 40),
      grade: text('grade', 20),
      result: text('result', 60),
      rank: whole('rank', 'Rank'),
      categoryRank: whole('categoryRank', 'Category rank'),
      category: text('category', 30),
      examMode: text('examMode', 30),
      note: text('note', 200),
    },
  };
}

const toPaper = (p: { id: string; code: string; name: string; maxMarks: unknown }): Paper => ({
  id: p.id,
  code: p.code,
  name: p.name,
  maxMarks: Number(p.maxMarks),
});

function toResult(r: ResultRow) {
  return {
    id: r.id,
    type: { id: r.type.id, name: r.type.name, code: r.type.code, stage: r.type.stage },
    academicYearId: r.academicYearId,
    hallTicket: r.hallTicket,
    applicationNo: r.applicationNo,
    marks: [...r.marks]
      .sort((a, b) => a.paper.sortOrder - b.paper.sortOrder)
      .map((m) => ({ ...toPaper(m.paper), marks: num(m.marks) })),
    total: num(r.total),
    maxTotal: num(r.maxTotal),
    percentage: num(r.percentage),
    grade: r.grade,
    result: r.result,
    rank: r.rank,
    categoryRank: r.categoryRank,
    category: r.category,
    examMode: r.examMode,
    note: r.note,
  };
}
export type PublicResult = ReturnType<typeof toResult>;
