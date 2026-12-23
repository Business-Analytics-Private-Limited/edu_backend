/**
 * EXAMS (ADR-0035): an exam has a type, an academic year, dates, its subjects with maximum and
 * pass marks, and the part of the structure it is for (a year, group, stream or one section) at
 * one branch or at every branch. See exam-scope.ts for which sections and students take part.
 *
 * Where the permission is needed: an exam for every branch needs it for the whole organization;
 * an exam for one branch, at that branch. Exams for every branch are seen by anyone who may see
 * exams somewhere (their students take part); a branch's exams only by those allowed there.
 *
 * Rules:
 *   - the exam dates lie inside its academic year, and the year is not closed;
 *   - at least one active section takes part;
 *   - a LOCKED exam can't be changed (unlock it first);
 *   - a subject with marks can't be removed, and its maximum can't go below a mark entered;
 *   - an exam with marks can't be deleted (lock it instead).
 *
 * Subjects: the New exam form offers the subjects attached to the chosen part of the structure
 * (subjectOptions). Each section is then expected to have marks only in ITS subjects (see
 * subjectsBySection in exam-scope.ts, with its two fallbacks for half-finished set-ups).
 * Each subject may carry a "portion" note: what the exam covers ("Ch 1-4, Trigonometry").
 *
 * Exams made of other exams (ADR-0043): internal exams added to the marks, and the exams of a
 * consolidated report card with their weights; see exam-parts.ts.
 *
 * Intermediate (+2) exams (ADR-0041): a subject may have no pass marks (JEE, EAMCET, NEET: marks
 * and ranks only); an exam may allow negative marks (down to minus the subject's maximum); and a
 * new exam without a subject list takes its type's pattern (exam-types.service.ts), keeping the
 * subjects the chosen part of the structure has.
 */
import { StudentsClient } from '@app/common/clients/students.client';
import { AcademicClient } from '@app/common/clients/academic.client';
import { TenantClient } from '@app/common/clients/tenant.client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ExamStatus, Prisma } from '@eduplatform/prisma-evaluation';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, can, canSomewhere, type Place } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { sectionLevel } from '@app/common/organization-types';
import { AuditService } from '@app/common/audit/audit.service';
import { assertBranchInUse } from '@app/common/academic/places';
import type { ClassTree } from '@app/common/academic/class-tree';
import {
  CreateExamDto,
  ExamsQuery,
  ExamSubjectDto,
  SubjectOptionsQuery,
  UpdateExamDto,
} from './dto/evaluation.dto';
import { partRows, partsOf, PARTS_INCLUDE } from './exam-parts';
import { participantsOf, sectionsOf, subjectsBySection, type ExamSection } from './exam-scope';
import { toScheme, type Scheme } from './grading';

const day = (value: string) => new Date(`${value}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);

/** The place an exam belongs to: its branch, or the whole organization. */
export const placeOfExam = (exam: { branchId: string | null }): Place => ({
  branchId: exam.branchId,
});

/** May the user see this exam at all? */
export function mayView(actor: CurrentUser, exam: { branchId: string | null }): boolean {
  return exam.branchId
    ? can(actor, 'evaluation.exam.view', { branchId: exam.branchId })
    : canSomewhere(actor, 'evaluation.exam.view');
}

/** One subject of an exam, with the subject's code and name. */
export interface ExamSubjectInfo {
  examSubjectId: string;
  subjectId: string;
  code: string;
  name: string;
  maxMarks: number;
  /** null = no pass mark: the subject gives no PASS / FAIL (ADR-0041). */
  passMarks: number | null;
  examDate: string | null;
  portion: string | null;
  /** The syllabus chapters the exam covers in this subject (ADR-0037), in syllabus order. */
  chapters: { id: string; name: string }[];
}

/** The scheme an exam uses: its own, or the organization's default (null = no grades). */
export async function schemeOfExam(
  db: Db,
  organizationId: string,
  gradingSchemeId: string | null,
): Promise<Scheme | null> {
  const row = await db.gradingScheme.findFirst({
    where: gradingSchemeId
      ? { id: gradingSchemeId, organizationId }
      : { organizationId, isDefault: true },
    include: { bands: true },
  });
  return row ? toScheme(row) : null;
}

/**
 * Everything the marks screens need about an exam: the exam, its subjects (with names), and the
 * sections that take part. Throws 404 when it doesn't exist or the user may not see it.
 * `actor` null = no staff check: only for the portal, AFTER its own checks (ReportCardsService).
 */
export async function examContext(
  db: Db,
  tenant: TenantClient,
  academic: AcademicClient,
  organizationId: string,
  id: string,
  actor: CurrentUser | null,
) {
  const exam = await db.exam.findFirst({
    where: { id, organizationId },
    include: { subjects: { orderBy: { sortOrder: 'asc' } }, examType: true, ...PARTS_INCLUDE },
  });
  if (!exam || (actor && !mayView(actor, exam))) throw new NotFoundException('Exam not found');
  const [organization, tree, subjectRows, chapters, links, scheme] = await Promise.all([
    tenant.organization(organizationId),
    academic.classTree(organizationId),
    academic.subjects(organizationId, { ids: exam.subjects.map((s) => s.subjectId) }),
    academic.chapters(organizationId, { ids: exam.subjects.flatMap((s) => s.chapterIds) }),
    academic.classSubjects(organizationId),
    schemeOfExam(db, organizationId, exam.gradingSchemeId),
  ]);
  const chapterRows = chapters.map((c) => ({ id: c.id, name: c.name }));
  const subjectById = new Map(subjectRows.map((s) => [s.id, s]));
  const subjects: ExamSubjectInfo[] = exam.subjects.map((s) => ({
    examSubjectId: s.id,
    subjectId: s.subjectId,
    code: subjectById.get(s.subjectId)?.code ?? '?',
    name: subjectById.get(s.subjectId)?.name ?? 'Deleted subject',
    maxMarks: Number(s.maxMarks),
    passMarks: s.passMarks === null ? null : Number(s.passMarks),
    examDate: s.examDate ? iso(s.examDate) : null,
    portion: s.portion,
    chapters: chapterRows.filter((c) => s.chapterIds.includes(c.id)),
  }));
  const sections = sectionsOf(tree, exam, sectionLevel(organization.type));
  /** Section id -> the subject ids it is expected to have marks in. */
  const sectionSubjects = subjectsBySection(
    links,
    tree,
    sections,
    subjects.map((s) => s.subjectId),
  );
  return {
    exam,
    subjects,
    sections,
    sectionSubjects,
    tree,
    scheme,
    organization,
    /** internalExams, consolidatedExams and ownWeight (ADR-0043). */
    ...partsOf(exam.parts),
  };
}

@Injectable()
export class ExamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly tenant: TenantClient,
    private readonly academic: AcademicClient,
    private readonly students: StudentsClient,
  ) {}

  /** The exams the user may see, newest first. */
  list(organizationId: string, query: ExamsQuery, actor: CurrentUser) {
    if (!canSomewhere(actor, 'evaluation.exam.view')) return Promise.resolve([]);
    return this.prisma.forOrganization(organizationId, async (db) => {
      const exams = await db.exam.findMany({
        where: {
          organizationId,
          academicYearId: query.academicYearId,
          examTypeId: query.examTypeId,
          status: query.status,
          // A branch's list shows its own exams and the exams for every branch.
          ...(query.branchId && { OR: [{ branchId: query.branchId }, { branchId: null }] }),
        },
        include: {
          examType: { select: { name: true, code: true } },
          _count: { select: { subjects: true, marks: true } },
          ...PARTS_INCLUDE,
        },
        orderBy: [{ startsOn: 'desc' }, { name: 'asc' }],
      });
      const visible = exams.filter((e) => mayView(actor, e));
      const [tree, years, branches] = await Promise.all([
        this.academic.classTree(organizationId),
        this.academic.academicYears(organizationId),
        this.academic.branches(organizationId),
      ]);
      const yearName = new Map(years.map((y) => [y.id, y.name]));
      const branchName = new Map(branches.map((b) => [b.id, b.name]));
      return visible.map(({ _count, ...e }) => ({
        id: e.id,
        name: e.name,
        examType: e.examType,
        academicYear: { id: e.academicYearId, name: yearName.get(e.academicYearId) ?? '' },
        appliesTo: { classId: e.classId, label: tree.label(e.classId) },
        branch: e.branchId ? { id: e.branchId, name: branchName.get(e.branchId) ?? '' } : null,
        startsOn: iso(e.startsOn),
        endsOn: iso(e.endsOn),
        status: e.status,
        negativeMarks: e.negativeMarks,
        subjectCount: _count.subjects,
        marksEntered: _count.marks,
        ...partsOf(e.parts),
      }));
    });
  }

  /** One exam: subjects, and per section the students and how many marks are in. */
  get(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const ctx = await examContext(db, this.tenant, this.academic, organizationId, id, actor);
      const { exam, subjects, sections, sectionSubjects, tree, scheme } = ctx;
      const [year, branch, participants, entered, uploads] = await Promise.all([
        this.academic.academicYear(organizationId, exam.academicYearId),
        exam.branchId
          ? this.academic.branches(organizationId, [exam.branchId]).then(([b]) => b ?? null)
          : null,
        participantsOf(
          this.students,
          organizationId,
          exam,
          sections.map((s) => s.id),
        ),
        db.examMark.groupBy({ by: ['classId'], where: { examId: id }, _count: true }),
        db.marksUpload.count({ where: { examId: id } }),
      ]);
      const branches = await this.academic.branches(organizationId, [
        ...new Set(sections.map((s) => s.branchId)),
      ]);
      const branchName = new Map(branches.map((b) => [b.id, b.name]));
      const studentsIn = new Map<string, number>();
      for (const p of participants.values())
        studentsIn.set(p.classId, (studentsIn.get(p.classId) ?? 0) + 1);
      const enteredIn = new Map(entered.map((e) => [e.classId, e._count]));
      return {
        id: exam.id,
        name: exam.name,
        examType: { id: exam.examType.id, name: exam.examType.name, code: exam.examType.code },
        academicYear: { id: exam.academicYearId, name: year?.name ?? '' },
        appliesTo: { classId: exam.classId, label: tree.label(exam.classId) },
        branch: branch ? { id: branch.id, name: branch.name } : null,
        startsOn: iso(exam.startsOn),
        endsOn: iso(exam.endsOn),
        status: exam.status,
        /** Marks may go below zero (negative marking, ADR-0041). */
        negativeMarks: exam.negativeMarks,
        /** Exams added into this one, and those of its consolidated report card (ADR-0043). */
        internalExams: ctx.internalExams,
        consolidatedExams: ctx.consolidatedExams,
        ownWeight: ctx.ownWeight,
        /** The grades used (the exam's own, or the default); `own` = chosen for this exam. */
        gradingScheme: scheme
          ? { id: scheme.id, name: scheme.name, own: exam.gradingSchemeId !== null }
          : null,
        subjects,
        sections: sections
          .map((s) => {
            const students = studentsIn.get(s.id) ?? 0;
            const subjectIds = [...(sectionSubjects.get(s.id) ?? [])];
            return {
              ...s,
              branchName: branchName.get(s.branchId) ?? '',
              subjectIds,
              students,
              marksExpected: students * subjectIds.length,
              marksEntered: enteredIn.get(s.id) ?? 0,
              canEnter:
                exam.status === 'OPEN' &&
                can(actor, 'evaluation.marks.enter', { branchId: s.branchId }),
            };
          })
          // By branch, then section.
          .sort(
            (a, b) => a.branchName.localeCompare(b.branchName) || a.label.localeCompare(b.label),
          ),
        uploadCount: uploads,
      };
    });
  }

  /**
   * For the New exam form: the subjects of the chosen part of the structure. A subject is listed
   * with how many of the exam's sections have it and where it is attached ("Junior › BiPC"), so
   * an exam for a whole year shows each group's subjects. The organization's other active
   * subjects come separately, for a subject that isn't attached to a class.
   */
  async subjectOptions(organizationId: string, query: SubjectOptionsQuery, actor: CurrentUser) {
    const tree = await this.academic.classTree(organizationId);
    const node = tree.get(query.classId);
    if (!node) throw new NotFoundException('That part of the structure was not found');
    const branchId = node.branchId ?? query.branchId ?? null;
    assertCan(actor, 'evaluation.exam.create', { branchId });
    const organization = await this.tenant.organization(organizationId);
    const sections = sectionsOf(
      tree,
      { classId: query.classId, branchId },
      sectionLevel(organization.type),
    );
    const [subjects, links, chapters] = await Promise.all([
      this.academic.subjects(organizationId, { activeOnly: true }),
      this.academic.classSubjects(organizationId),
      // The syllabus, so the form can offer each subject's chapters to tick.
      this.academic
        .chapters(organizationId, { activeOnly: true })
        .then((rows) => rows.map((c) => ({ id: c.id, name: c.name, subjectId: c.subjectId }))),
    ]);
    // subject id -> the sections that have it, and the classes it is attached to.
    const inSections = new Map<string, Set<string>>();
    const attachedTo = new Map<string, Set<string>>();
    let withoutSubjects = 0;
    for (const section of sections) {
      const pathIds = new Set(tree.path(section.id).map((c) => c.id));
      if (!links.some((l) => pathIds.has(l.classId))) withoutSubjects++;
      for (const l of links) {
        if (!pathIds.has(l.classId)) continue;
        if (!inSections.has(l.subjectId)) inSections.set(l.subjectId, new Set());
        if (!attachedTo.has(l.subjectId)) attachedTo.set(l.subjectId, new Set());
        inSections.get(l.subjectId)!.add(section.id);
        attachedTo.get(l.subjectId)!.add(l.classId);
      }
    }
    const brief = (s: { id: string; code: string; name: string }) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      chapters: chapters
        .filter((c) => c.subjectId === s.id)
        .map((c) => ({ id: c.id, name: c.name })),
    });
    return {
      appliesTo: { classId: node.id, label: tree.label(node.id) },
      sections: sections.length,
      /** Sections with no subjects attached yet: they take every subject of the exam. */
      sectionsWithoutSubjects: withoutSubjects,
      subjects: subjects
        .filter((s) => inSections.has(s.id))
        .map((s) => ({
          ...brief(s),
          sections: inSections.get(s.id)!.size,
          attachedTo: [...attachedTo.get(s.id)!].map((id) => tree.label(id)).sort(),
        })),
      otherSubjects: subjects.filter((s) => !inSections.has(s.id)).map(brief),
    };
  }

  create(organizationId: string, dto: CreateExamDto, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const tree = await this.academic.classTree(organizationId);
      const node = tree.get(dto.classId);
      if (!node || !node.isActive)
        throw new BadRequestException('That part of the structure was not found');
      // An exam for one section belongs to that section's branch.
      const branchId = node.branchId ?? dto.branchId ?? null;
      if (node.branchId && dto.branchId && dto.branchId !== node.branchId) {
        throw new BadRequestException('That section belongs to another branch');
      }
      const place: Place = { branchId };
      assertCan(actor, 'evaluation.exam.create', place);
      if (branchId) await assertBranchInUse(this.academic, organizationId, branchId);
      const type = await this.checkType(db, organizationId, dto.examTypeId);
      const year = await this.checkDates(
        db,
        organizationId,
        dto.academicYearId,
        dto.startsOn,
        dto.endsOn,
      );
      const organization = await this.tenant.organization(organizationId);
      const sections = sectionsOf(
        tree,
        { classId: dto.classId, branchId },
        sectionLevel(organization.type),
      );
      if (sections.length === 0) {
        throw new BadRequestException(
          `There are no active sections under ${tree.label(dto.classId)}${branchId ? ' at this branch' : ''}`,
        );
      }
      const subjects =
        dto.subjects ??
        (await this.subjectsFromPattern(organizationId, tree, sections, type.subjects, type.name));
      await this.checkSubjects(db, organizationId, subjects, dto.startsOn, dto.endsOn);
      if (dto.gradingSchemeId) await this.checkScheme(db, organizationId, dto.gradingSchemeId);
      const parts = await partRows(
        db,
        {
          id: null,
          organizationId,
          organizationType: organization.type,
          academicYearId: dto.academicYearId,
          sections,
        },
        tree,
        {
          internalExamIds: dto.internalExamIds ?? [],
          consolidatedExams: dto.consolidatedExams ?? [],
        },
        actor,
      );

      const exam = await db.exam.create({
        data: {
          organizationId,
          examTypeId: dto.examTypeId,
          academicYearId: dto.academicYearId,
          name: dto.name.trim(),
          classId: dto.classId,
          branchId,
          startsOn: day(dto.startsOn),
          endsOn: day(dto.endsOn),
          gradingSchemeId: dto.gradingSchemeId ?? null,
          negativeMarks: dto.negativeMarks ?? type.negativeMarks,
          createdBy: actor.id,
          subjects: { create: this.subjectRows(organizationId, subjects) },
        },
      });
      if (parts.length > 0) {
        await db.examPart.createMany({ data: parts.map((p) => ({ ...p, examId: exam.id })) });
      }
      await this.audit.log(db, actor, {
        action: 'create',
        entity: 'exam',
        entityId: exam.id,
        branchId,
        details: {
          name: exam.name,
          year: year.name,
          appliesTo: tree.label(dto.classId),
          subjects: subjects.length,
          negativeMarks: exam.negativeMarks,
          internalExams: parts.filter((p) => p.kind === 'INTERNAL').length,
          consolidatedExams: parts.filter((p) => p.kind === 'CONSOLIDATED').length,
        },
      });
      return { id: exam.id, name: exam.name, sections: sections.length };
    });
  }

  update(organizationId: string, id: string, dto: UpdateExamDto, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const ctx = await examContext(db, this.tenant, this.academic, organizationId, id, actor);
      const { exam } = ctx;
      assertCan(actor, 'evaluation.exam.update', placeOfExam(exam));
      if (exam.status === 'LOCKED')
        throw new BadRequestException('The exam is locked: unlock it first');
      if (dto.examTypeId) await this.checkType(db, organizationId, dto.examTypeId);
      if (dto.gradingSchemeId) await this.checkScheme(db, organizationId, dto.gradingSchemeId);
      if (dto.startsOn || dto.endsOn) {
        await this.checkDates(
          db,
          organizationId,
          exam.academicYearId,
          dto.startsOn ?? iso(exam.startsOn),
          dto.endsOn ?? iso(exam.endsOn),
        );
      }
      const negativeMarks = dto.negativeMarks ?? exam.negativeMarks;
      if (!negativeMarks) {
        const below = await db.examMark.count({ where: { examId: id, marks: { lt: 0 } } });
        if (below > 0) {
          throw new BadRequestException(
            `${below} mark(s) below zero are entered: negative marks can't be switched off`,
          );
        }
      }
      if (dto.subjects) {
        await this.replaceSubjects(db, organizationId, exam, dto.subjects, {
          startsOn: dto.startsOn ?? iso(exam.startsOn),
          endsOn: dto.endsOn ?? iso(exam.endsOn),
        });
      } else if (dto.startsOn || dto.endsOn) {
        // New dates: the subjects' own dates must still lie inside them.
        const startsOn = dto.startsOn ?? iso(exam.startsOn);
        const endsOn = dto.endsOn ?? iso(exam.endsOn);
        const outside = exam.subjects.find(
          (s) => s.examDate && (iso(s.examDate) < startsOn || iso(s.examDate) > endsOn),
        );
        if (outside) {
          throw new BadRequestException(
            `A subject's date (${iso(outside.examDate!)}) is outside the new exam dates`,
          );
        }
      }
      if (dto.internalExamIds || dto.consolidatedExams) {
        // A list left out stays as it is.
        const parts = await partRows(
          db,
          {
            id,
            organizationId,
            organizationType: ctx.organization.type,
            academicYearId: exam.academicYearId,
            sections: ctx.sections,
          },
          ctx.tree,
          {
            internalExamIds: dto.internalExamIds ?? ctx.internalExams.map((e) => e.id),
            consolidatedExams:
              dto.consolidatedExams ??
              ctx.consolidatedExams.map((e) => ({ examId: e.id, weight: e.weight })),
          },
          actor,
        );
        await db.examPart.deleteMany({ where: { examId: id } });
        if (parts.length > 0) {
          await db.examPart.createMany({ data: parts.map((p) => ({ ...p, examId: id })) });
        }
      }
      await db.exam.update({
        where: { id },
        data: {
          examTypeId: dto.examTypeId,
          name: dto.name?.trim(),
          startsOn: dto.startsOn ? day(dto.startsOn) : undefined,
          endsOn: dto.endsOn ? day(dto.endsOn) : undefined,
          negativeMarks: dto.negativeMarks,
          // null = back to the organization's default scheme; undefined = unchanged.
          gradingSchemeId: dto.gradingSchemeId,
        },
      });
      await this.audit.log(db, actor, {
        action: 'update',
        entity: 'exam',
        entityId: id,
        branchId: exam.branchId,
        details: { ...dto, subjects: dto.subjects?.length } as unknown as Prisma.InputJsonValue,
      });
      return { id, updated: true };
    });
  }

  delete(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const { exam } = await examContext(db, this.tenant, this.academic, organizationId, id, actor);
      assertCan(actor, 'evaluation.exam.delete', placeOfExam(exam));
      const marks = await db.examMark.count({ where: { examId: id } });
      if (marks > 0) {
        throw new BadRequestException(
          `${marks} mark(s) are entered for this exam: lock it instead of deleting it`,
        );
      }
      const use = await this.usedBy(db, organizationId, id);
      if (use) {
        throw new BadRequestException(
          `This exam is a part of "${use.exam.name}": take it out there first (Edit exam)`,
        );
      }
      await db.exam.delete({ where: { id } });
      await this.audit.log(db, actor, {
        action: 'delete',
        entity: 'exam',
        entityId: id,
        branchId: exam.branchId,
        details: { name: exam.name },
      });
      return { deleted: true };
    });
  }

  /** Lock (no more marks) or unlock an exam. */
  setStatus(organizationId: string, id: string, status: ExamStatus, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const ctx = await examContext(db, this.tenant, this.academic, organizationId, id, actor);
      const { exam } = ctx;
      assertCan(actor, 'evaluation.exam.update', placeOfExam(exam));
      if (exam.status === status) return { id, status };
      // A locked exam's result is final, so everything it is made of must be final too (ADR-0043).
      const openPart = [...ctx.internalExams, ...ctx.consolidatedExams].find(
        (e) => e.status === 'OPEN',
      );
      if (status === 'LOCKED' && openPart) {
        throw new BadRequestException(
          `Lock "${openPart.name}" first: its marks are a part of this exam`,
        );
      }
      const use = await this.usedBy(db, organizationId, id, 'LOCKED');
      if (status === 'OPEN' && use) {
        throw new BadRequestException(
          `Unlock "${use.exam.name}" first: this exam's marks are a part of it`,
        );
      }
      await db.exam.update({ where: { id }, data: { status } });
      await this.audit.log(db, actor, {
        action: status === 'LOCKED' ? 'lock' : 'unlock',
        entity: 'exam',
        entityId: id,
        branchId: exam.branchId,
        details: { name: exam.name },
      });
      return { id, status };
    });
  }

  // --- checks ------------------------------------------------------------------------------------

  /** An exam (of this status) that takes in this one as an internal or consolidated exam. */
  private usedBy(db: Db, organizationId: string, id: string, status?: ExamStatus) {
    return db.examPart.findFirst({
      where: { organizationId, partExamId: id, ...(status && { exam: { is: { status } } }) },
      include: { exam: { select: { name: true } } },
    });
  }

  private async checkType(db: Db, organizationId: string, examTypeId: string) {
    const type = await db.examType.findFirst({
      where: { id: examTypeId, organizationId },
      include: { subjects: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!type) throw new BadRequestException('Exam type not found');
    if (!type.isActive)
      throw new BadRequestException(`The exam type "${type.name}" is switched off`);
    return type;
  }

  /**
   * A new exam without a subject list: the type's pattern, keeping the subjects that the exam's
   * sections have (attached to a section or a class above it). When none of the sections has
   * subjects attached yet, the whole pattern.
   */
  private async subjectsFromPattern(
    organizationId: string,
    tree: ClassTree,
    sections: ExamSection[],
    pattern: { subjectId: string; maxMarks: Prisma.Decimal; passMarks: Prisma.Decimal | null }[],
    typeName: string,
  ): Promise<ExamSubjectDto[]> {
    if (pattern.length === 0) {
      throw new BadRequestException(
        `Choose the subjects: the exam type "${typeName}" has no subjects in its pattern`,
      );
    }
    const links = await this.academic.classSubjects(organizationId);
    const attached = new Set<string>();
    for (const section of sections) {
      const pathIds = new Set(tree.path(section.id).map((c) => c.id));
      for (const l of links) if (pathIds.has(l.classId)) attached.add(l.subjectId);
    }
    const kept = attached.size === 0 ? pattern : pattern.filter((p) => attached.has(p.subjectId));
    if (kept.length === 0) {
      throw new BadRequestException(
        `None of the subjects of "${typeName}" is taught in ${tree.label(sections[0].id)}: choose the subjects`,
      );
    }
    return kept.map((p) => ({
      subjectId: p.subjectId,
      maxMarks: Number(p.maxMarks),
      passMarks: p.passMarks === null ? null : Number(p.passMarks),
    }));
  }

  private async checkScheme(db: Db, organizationId: string, id: string) {
    const scheme = await db.gradingScheme.findFirst({ where: { id, organizationId } });
    if (!scheme) throw new BadRequestException('Grading scheme not found');
  }

  /** The year exists, isn't closed, and holds the dates. */
  private async checkDates(
    db: Db,
    organizationId: string,
    yearId: string,
    startsOn: string,
    endsOn: string,
  ) {
    const year = await this.academic.academicYear(organizationId, yearId);
    if (!year) throw new BadRequestException('Academic year not found');
    if (year.status === 'CLOSED')
      throw new BadRequestException(`The academic year ${year.name} is closed`);
    if (startsOn > endsOn) throw new BadRequestException('The exam ends before it starts');
    if (startsOn < iso(year.startsOn) || endsOn > iso(year.endsOn)) {
      throw new BadRequestException(
        `The exam dates must be inside ${year.name} (${iso(year.startsOn)} to ${iso(year.endsOn)})`,
      );
    }
    return year;
  }

  /**
   * Each subject once, existing and active, with pass marks not above the maximum, and its date
   * (if any) inside the exam's dates.
   */
  private async checkSubjects(
    db: Db,
    organizationId: string,
    subjects: ExamSubjectDto[],
    startsOn: string,
    endsOn: string,
    /** Chapters already ticked on the exam: still allowed after being switched off. */
    alreadyTicked: Set<string> = new Set(),
  ) {
    const ids = subjects.map((s) => s.subjectId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('A subject appears twice');
    const found = await this.academic.subjects(organizationId, { ids });
    if (found.length !== ids.length) throw new BadRequestException('A subject was not found');
    const off = found.filter((s) => !s.isActive);
    if (off.length > 0)
      throw new BadRequestException(`Switched-off subject: ${off.map((s) => s.name).join(', ')}`);
    const byId = new Map(found.map((s) => [s.id, s]));
    for (const s of subjects) {
      if (s.passMarks != null && s.passMarks > s.maxMarks) {
        throw new BadRequestException(
          `${byId.get(s.subjectId)!.name}: pass marks are above the maximum marks`,
        );
      }
      if (s.examDate && (s.examDate < startsOn || s.examDate > endsOn)) {
        throw new BadRequestException(
          `${byId.get(s.subjectId)!.name}: the date ${s.examDate} is outside the exam (${startsOn} to ${endsOn})`,
        );
      }
    }
    // Chapters: each one of that subject's syllabus, and in use (unless already ticked).
    const chapterIds = subjects.flatMap((s) => s.chapterIds ?? []);
    if (chapterIds.length > 0) {
      const chapters = await this.academic.chapters(organizationId, { ids: chapterIds });
      const chapterById = new Map(chapters.map((c) => [c.id, c]));
      for (const s of subjects) {
        for (const id of s.chapterIds ?? []) {
          const chapter = chapterById.get(id);
          if (!chapter || chapter.subjectId !== s.subjectId) {
            throw new BadRequestException(
              `${byId.get(s.subjectId)!.name}: a chapter is not in this subject's syllabus`,
            );
          }
          if (!chapter.isActive && !alreadyTicked.has(id)) {
            throw new BadRequestException(`The chapter "${chapter.name}" is switched off`);
          }
        }
      }
    }
  }

  private subjectRows(organizationId: string, subjects: ExamSubjectDto[]) {
    return subjects.map((s, index) => ({
      organizationId,
      subjectId: s.subjectId,
      maxMarks: s.maxMarks,
      passMarks: s.passMarks ?? null,
      examDate: s.examDate ? day(s.examDate) : null,
      portion: s.portion?.trim() || null,
      chapterIds: s.chapterIds ?? [],
      sortOrder: index,
    }));
  }

  /**
   * The new subject list: kept subjects get their new marks and order; new ones are added; a
   * removed subject must have no marks; a maximum can't go below a mark already entered.
   */
  private async replaceSubjects(
    db: Db,
    organizationId: string,
    exam: { id: string; subjects: { id: string; subjectId: string; chapterIds: string[] }[] },
    subjects: ExamSubjectDto[],
    dates: { startsOn: string; endsOn: string },
  ) {
    await this.checkSubjects(
      db,
      organizationId,
      subjects,
      dates.startsOn,
      dates.endsOn,
      new Set(exam.subjects.flatMap((s) => s.chapterIds)),
    );
    const wanted = new Map(subjects.map((s, i) => [s.subjectId, { ...s, sortOrder: i }]));
    for (const current of exam.subjects) {
      const next = wanted.get(current.subjectId);
      const highest = await db.examMark.aggregate({
        where: { examSubjectId: current.id },
        _max: { marks: true },
        _min: { marks: true },
        _count: true,
      });
      if (!next) {
        if (highest._count > 0)
          throw new BadRequestException("A subject with marks entered can't be removed");
        await db.examSubject.delete({ where: { id: current.id } });
        continue;
      }
      if (highest._max.marks !== null && Number(highest._max.marks) > next.maxMarks) {
        throw new BadRequestException(
          `A mark of ${Number(highest._max.marks)} is already entered: the maximum can't be ${next.maxMarks}`,
        );
      }
      if (highest._min.marks !== null && Number(highest._min.marks) < -next.maxMarks) {
        throw new BadRequestException(
          `A mark of ${Number(highest._min.marks)} is already entered: the maximum can't be ${next.maxMarks}`,
        );
      }
      await db.examSubject.update({
        where: { id: current.id },
        data: {
          maxMarks: next.maxMarks,
          passMarks: next.passMarks ?? null,
          examDate: next.examDate ? day(next.examDate) : null,
          portion: next.portion?.trim() || null,
          chapterIds: next.chapterIds ?? [],
          sortOrder: next.sortOrder,
        },
      });
      wanted.delete(current.subjectId);
    }
    if (wanted.size > 0) {
      await db.examSubject.createMany({
        data: [...wanted.values()].map((s) => ({
          organizationId,
          examId: exam.id,
          subjectId: s.subjectId,
          maxMarks: s.maxMarks,
          passMarks: s.passMarks ?? null,
          examDate: s.examDate ? day(s.examDate) : null,
          portion: s.portion?.trim() || null,
          chapterIds: s.chapterIds ?? [],
          sortOrder: s.sortOrder,
        })),
      });
    }
  }
}

export type { ExamSection };
