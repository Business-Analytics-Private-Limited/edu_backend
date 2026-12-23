/**
 * THE CLASS TEACHER'S REMARKS (ADR-0043): a few words about each student in an exam, printed on
 * the report card (one exam's and the consolidated one of that exam).
 *
 * Written per section, like marks: reading needs "evaluation.marks.view", writing
 * "evaluation.marks.enter" at the section's branch, while the exam is OPEN (locking publishes the
 * report cards to parents).
 */
import { AcademicClient } from '@app/common/clients/academic.client';
import { StudentsClient } from '@app/common/clients/students.client';
import { TenantClient } from '@app/common/clients/tenant.client';
import { BadRequestException, Injectable } from '@nestjs/common';
import { AuditService } from '@app/common/audit/audit.service';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, can } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { SaveRemarksDto } from './dto/evaluation.dto';
import { byRoll } from './exam-scope';
import { examContext } from './exams.service';
import { computeResults } from './marks.service';

@Injectable()
export class RemarksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly tenant: TenantClient,
    private readonly academic: AcademicClient,
    private readonly students: StudentsClient,
  ) {}

  /** A section's students in roll order, each with their result and remark. */
  list(organizationId: string, examId: string, sectionId: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const { ctx, section } = await this.section(db, organizationId, examId, sectionId, actor);
      assertCan(actor, 'evaluation.marks.view', { branchId: section.branchId });
      const { rows } = await computeResults(db, this.students, ctx);
      const students = rows.filter((r) => r.classId === sectionId).sort(byRoll);
      const remarks = await db.examRemark.findMany({ where: { organizationId, examId } });
      const remarkOf = new Map(remarks.map((r) => [r.studentId, r.remark]));
      return {
        exam: { id: ctx.exam.id, name: ctx.exam.name, status: ctx.exam.status },
        section,
        canEnter:
          ctx.exam.status === 'OPEN' &&
          can(actor, 'evaluation.marks.enter', { branchId: section.branchId }),
        students: students.map((r) => ({
          studentId: r.studentId,
          admissionNo: r.admissionNo,
          fullName: r.fullName,
          rollNo: r.rollNo,
          percentage: r.percentage,
          grade: r.grade,
          result: r.result,
          remark: remarkOf.get(r.studentId) ?? null,
        })),
      };
    });
  }

  /** Saves the remarks sent; an empty one is removed. */
  save(organizationId: string, examId: string, dto: SaveRemarksDto, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const { ctx, section } = await this.section(db, organizationId, examId, dto.sectionId, actor);
      assertCan(actor, 'evaluation.marks.enter', { branchId: section.branchId });
      if (ctx.exam.status !== 'OPEN')
        throw new BadRequestException('The exam is locked: unlock it to change remarks');
      const { rows } = await computeResults(db, this.students, ctx);
      const inSection = new Set(
        rows.filter((r) => r.classId === section.id).map((r) => r.studentId),
      );
      if (dto.entries.some((e) => !inSection.has(e.studentId)))
        throw new BadRequestException('A student is not in this section for this exam');

      let saved = 0;
      let removed = 0;
      for (const { studentId, remark: typed } of dto.entries) {
        const remark = typed.trim();
        if (!remark) {
          removed += (await db.examRemark.deleteMany({ where: { examId, studentId } })).count;
          continue;
        }
        const data = {
          remark,
          classId: section.id,
          branchId: section.branchId,
          enteredBy: actor.id,
        };
        await db.examRemark.upsert({
          where: { examId_studentId: { examId, studentId } },
          create: { organizationId, examId, studentId, ...data },
          update: data,
        });
        saved++;
      }
      await this.audit.log(db, actor, {
        action: 'enter remarks',
        entity: 'exam',
        entityId: examId,
        branchId: section.branchId,
        details: { exam: ctx.exam.name, section: section.label, saved, removed },
      });
      return { saved, removed };
    });
  }

  private async section(
    db: Db,
    organizationId: string,
    examId: string,
    sectionId: string,
    actor: CurrentUser,
  ) {
    const ctx = await examContext(db, this.tenant, this.academic, organizationId, examId, actor);
    const section = ctx.sections.find((s) => s.id === sectionId);
    if (!section) throw new BadRequestException('That section is not part of this exam');
    return { ctx, section };
  }
}
