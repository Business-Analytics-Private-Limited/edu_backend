/**
 * THE PORTAL, for parents and students: only the students their login is linked to
 * (CurrentUser.studentIds), read-only.
 *
 *   me()            who is logged in and their students (a parent: all their children)
 *   student(id)     one student's profile: name, admission no, branch, current section
 *   attendance(id)  one student's attendance over a period (with the Attendance module)
 *   exams(id), examResult(id, examId), reportCard(id, examId)
 *                   results of LOCKED exams, and the report card PDF (with the Evaluation
 *                   module, ADR-0037). An exam still open is never shown: marks may change.
 *
 * Any other student id gives 404, exactly as if it didn't exist.
 */
import { TenantClient } from '@app/common/clients/tenant.client';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@app/common/current-user';
import { PrismaService } from '../../prisma/prisma.service';
import { ClassTree } from '../academic/class-tree';
import { AttendanceReader } from '../attendance/attendance-reader.service';
import { LeaveService } from '../attendance/leave.service';
import { PortalLeaveDto } from '../attendance/dto/leave.dto';
import { ReportCardsService } from '../evaluation/report-cards.service';
import { PortalRangeQuery } from './dto/portal.dto';

/** What a parent or student may see of a student. */
const STUDENT_FIELDS = {
  id: true,
  fullName: true,
  surname: true,
  admissionNo: true,
  dateOfBirth: true,
  status: true,
  branch: { select: { name: true } },
  enrolments: {
    orderBy: [{ enrolledOn: 'desc' as const }, { createdAt: 'desc' as const }],
    take: 1,
    select: { rollNo: true, classId: true, academicYear: { select: { name: true } } },
  },
};

/** The current placement as text ("Junior › MPC › JEE Mains › JEE-A"), instead of class ids. */
function withPlacement<
  T extends {
    enrolments: { classId: string; rollNo: string | null; academicYear: { name: string } }[];
  },
>(tree: ClassTree, student: T, organizationName: string) {
  const { enrolments, ...rest } = student;
  const current = enrolments[0];
  return {
    ...rest,
    // Organizations are kept by Tenant.
    organization: { name: organizationName },
    placement: current
      ? {
          academicYear: current.academicYear.name,
          section: tree.label(current.classId),
          rollNo: current.rollNo,
        }
      : null,
  };
}

@Injectable()
export class PortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reportCards: ReportCardsService,
    private readonly attendanceReader: AttendanceReader,
    private readonly leave: LeaveService,
    private readonly tenant: TenantClient,
  ) {}

  me(actor: CurrentUser) {
    return this.prisma.forOrganization(actor.organizationId!, async (db) => {
      const [students, tree, organization] = await Promise.all([
        db.student.findMany({
          where: { id: { in: actor.studentIds } },
          select: STUDENT_FIELDS,
          orderBy: { fullName: 'asc' },
        }),
        ClassTree.load(db, actor.organizationId!),
        this.tenant.organization(actor.organizationId!),
      ]);
      return {
        name: actor.name,
        kind: actor.kind,
        attendance: actor.enabledModules.includes('attendance'),
        results: actor.enabledModules.includes('evaluation'),
        students: students.map((s) => withPlacement(tree, s, organization.name)),
      };
    });
  }

  student(actor: CurrentUser, studentId: string) {
    this.checkLinked(actor, studentId);
    return this.prisma.forOrganization(actor.organizationId!, async (db) => {
      const student = await db.student.findFirst({
        where: { id: studentId },
        select: {
          ...STUDENT_FIELDS,
          guardians: {
            select: {
              relation: true,
              isPrimary: true,
              guardian: { select: { fullName: true, phone: true } },
            },
          },
        },
      });
      if (!student) throw new NotFoundException('Student not found');
      const organization = await this.tenant.organization(actor.organizationId!);
      return withPlacement(
        await ClassTree.load(db, actor.organizationId!),
        student,
        organization.name,
      );
    });
  }

  attendance(actor: CurrentUser, studentId: string, query: PortalRangeQuery) {
    this.checkLinked(actor, studentId);
    if (!actor.enabledModules.includes('attendance')) {
      throw new ForbiddenException('Attendance is not switched on for your school');
    }
    // Read through the Attendance module (ADR-0039): counts, days, leave requests and alerts.
    return this.attendanceReader.forStudent(actor.organizationId!, studentId, query.from, query.to);
  }

  /** A parent or student asks for leave (the Attendance module decides the rest). */
  requestLeave(actor: CurrentUser, studentId: string, dto: PortalLeaveDto) {
    this.checkLinked(actor, studentId);
    if (!actor.enabledModules.includes('attendance')) {
      throw new ForbiddenException('Attendance is not switched on for your school');
    }
    return this.leave.createForPortal(actor, studentId, dto);
  }

  exams(actor: CurrentUser, studentId: string) {
    this.checkResults(actor, studentId);
    return this.reportCards.portalExams(actor.organizationId!, studentId);
  }

  examResult(actor: CurrentUser, studentId: string, examId: string) {
    this.checkResults(actor, studentId);
    return this.reportCards.portalResult(actor.organizationId!, examId, studentId);
  }

  reportCard(actor: CurrentUser, studentId: string, examId: string) {
    this.checkResults(actor, studentId);
    return this.reportCards.forPortal(actor.organizationId!, examId, studentId);
  }

  private checkResults(actor: CurrentUser, studentId: string) {
    this.checkLinked(actor, studentId);
    if (!actor.enabledModules.includes('evaluation')) {
      throw new ForbiddenException('Results are not switched on for your school');
    }
  }

  /** 404 for any student the login isn't linked to. */
  private checkLinked(actor: CurrentUser, studentId: string) {
    if (!actor.studentIds.includes(studentId)) throw new NotFoundException('Student not found');
  }
}
