/**
 * EXAM TYPES (ADR-0035): the organization's kinds of exam, e.g. Weekly test (WT), Quarterly (Q),
 * Half-yearly (HY), Grand test (GT). Name and code are unique in the organization.
 *
 * For the whole organization: changing them needs "evaluation.settings.update" there; anyone who
 * may see exams somewhere may list them. A type in use by an exam can't be deleted: switch it
 * off (isActive) instead, so it is no longer offered for new exams.
 *
 * Patterns (ADR-0041): a type may list its usual subjects with maximum and pass marks, e.g. MAINS
 * = Physics 100, Chemistry 100, Maths 100, with negative marks and no pass marks; IPE = English
 * 100 / 35, Maths A 75 / 27 .... A new exam of the type starts with them, so an intermediate
 * college's weekly tests take one step to create. Changing a pattern doesn't change exams made
 * before.
 */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, canSomewhere } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '@app/common/audit/audit.service';
import { AcademicClient } from '@app/common/clients/academic.client';
import { CreateExamTypeDto, ExamTypeSubjectDto, UpdateExamTypeDto } from './dto/evaluation.dto';

const WHOLE_ORGANIZATION = {};

@Injectable()
export class ExamTypesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly academic: AcademicClient,
  ) {}

  /** Every type, in display order, with how many exams use it. */
  list(organizationId: string, actor: CurrentUser) {
    if (
      !canSomewhere(actor, 'evaluation.exam.view') &&
      !canSomewhere(actor, 'evaluation.settings.view')
    ) {
      return Promise.resolve([]);
    }
    return this.prisma.forOrganization(organizationId, async (db) => {
      const types = await db.examType.findMany({
        where: { organizationId },
        include: {
          _count: { select: { exams: true } },
          subjects: { orderBy: { sortOrder: 'asc' } },
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      });
      const subjectIds = [...new Set(types.flatMap((t) => t.subjects.map((s) => s.subjectId)))];
      const found =
        subjectIds.length > 0
          ? await this.academic.subjects(organizationId, { ids: subjectIds })
          : [];
      const subjectById = new Map(found.map((s) => [s.id, s]));
      return types.map(({ _count, subjects, ...t }) => ({
        ...t,
        examCount: _count.exams,
        /** The pattern: the subjects a new exam of this type starts with. */
        subjects: subjects.map((s) => ({
          subjectId: s.subjectId,
          code: subjectById.get(s.subjectId)?.code ?? '?',
          name: subjectById.get(s.subjectId)?.name ?? 'Deleted subject',
          maxMarks: Number(s.maxMarks),
          passMarks: s.passMarks === null ? null : Number(s.passMarks),
        })),
      }));
    });
  }

  create(organizationId: string, dto: CreateExamTypeDto, actor: CurrentUser) {
    assertCan(actor, 'evaluation.settings.update', WHOLE_ORGANIZATION);
    return this.prisma.forOrganization(organizationId, async (db) => {
      const type = await db.examType.create({
        data: {
          organizationId,
          name: dto.name.trim(),
          code: dto.code.trim().toUpperCase(),
          description: dto.description?.trim() || null,
          sortOrder: dto.sortOrder ?? 0,
          negativeMarks: dto.negativeMarks ?? false,
        },
      });
      if (dto.subjects) await this.savePattern(db, organizationId, type.id, dto.subjects);
      await this.audit.log(db, actor, {
        action: 'create',
        entity: 'exam_type',
        entityId: type.id,
        details: { name: type.name, code: type.code, subjects: dto.subjects?.length ?? 0 },
      });
      return type;
    });
  }

  update(organizationId: string, id: string, dto: UpdateExamTypeDto, actor: CurrentUser) {
    assertCan(actor, 'evaluation.settings.update', WHOLE_ORGANIZATION);
    return this.prisma.forOrganization(organizationId, async (db) => {
      await this.find(db, organizationId, id);
      const type = await db.examType.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          code: dto.code?.trim().toUpperCase(),
          description: dto.description === undefined ? undefined : dto.description.trim() || null,
          isActive: dto.isActive,
          sortOrder: dto.sortOrder,
          negativeMarks: dto.negativeMarks,
        },
      });
      if (dto.subjects) await this.savePattern(db, organizationId, id, dto.subjects);
      await this.audit.log(db, actor, {
        action: 'update',
        entity: 'exam_type',
        entityId: id,
        details: { ...dto, subjects: dto.subjects?.length },
      });
      return type;
    });
  }

  delete(organizationId: string, id: string, actor: CurrentUser) {
    assertCan(actor, 'evaluation.settings.update', WHOLE_ORGANIZATION);
    return this.prisma.forOrganization(organizationId, async (db) => {
      const type = await this.find(db, organizationId, id);
      const used = await db.exam.count({ where: { examTypeId: id } });
      if (used > 0) {
        throw new BadRequestException(
          `${used} exam(s) use "${type.name}": switch it off instead, so it isn't offered for new exams`,
        );
      }
      await db.examType.delete({ where: { id } });
      await this.audit.log(db, actor, {
        action: 'delete',
        entity: 'exam_type',
        entityId: id,
        details: { name: type.name, code: type.code },
      });
      return { deleted: true };
    });
  }

  /** Replaces a type's pattern: each subject once, existing and active, pass not above maximum. */
  private async savePattern(
    db: Db,
    organizationId: string,
    examTypeId: string,
    subjects: ExamTypeSubjectDto[],
  ) {
    const ids = subjects.map((s) => s.subjectId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('A subject appears twice');
    const found = ids.length > 0 ? await this.academic.subjects(organizationId, { ids }) : [];
    if (found.length !== ids.length) throw new BadRequestException('A subject was not found');
    const off = found.filter((s) => !s.isActive);
    if (off.length > 0)
      throw new BadRequestException(`Switched-off subject: ${off.map((s) => s.name).join(', ')}`);
    const nameOf = new Map(found.map((s) => [s.id, s.name]));
    for (const s of subjects) {
      if (s.passMarks != null && s.passMarks > s.maxMarks) {
        throw new BadRequestException(
          `${nameOf.get(s.subjectId)}: pass marks are above the maximum marks`,
        );
      }
    }
    await db.examTypeSubject.deleteMany({ where: { examTypeId } });
    if (subjects.length > 0) {
      await db.examTypeSubject.createMany({
        data: subjects.map((s, index) => ({
          organizationId,
          examTypeId,
          subjectId: s.subjectId,
          maxMarks: s.maxMarks,
          passMarks: s.passMarks ?? null,
          sortOrder: index,
        })),
      });
    }
  }

  private async find(db: Db, organizationId: string, id: string) {
    const type = await db.examType.findFirst({ where: { id, organizationId } });
    if (!type) throw new NotFoundException('Exam type not found');
    return type;
  }
}
