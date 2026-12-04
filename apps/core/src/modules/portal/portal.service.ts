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
import { AcademicClient } from '@app/common/clients/academic.client';
import { TenantClient } from '@app/common/clients/tenant.client';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@app/common/current-user';
import { PrismaService } from '../../prisma/prisma.service';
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
  branchId: true,
  enrolments: {
    orderBy: [{ enrolledOn: 'desc' as const }, { createdAt: 'desc' as const }],
    take: 1,
    select: { rollNo: true, classId: true, academicYearId: true },
  },
};

type PortalStudent = {
  branchId: string;
  enrolments: { classId: string; rollNo: string | null; academicYearId: string }[];
};

@Injectable()
export class PortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reportCards: ReportCardsService,
    private readonly attendanceReader: AttendanceReader,
    private readonly leave: LeaveService,
    private readonly tenant: TenantClient,
    private readonly academic: AcademicClient,
  ) {}

  me(actor: CurrentUser) {
    return this.prisma.forOrganization(actor.organizationId!, async (db) => {
      const students = await db.student.findMany({
        where: { id: { in: actor.studentIds } },
        select: STUDENT_FIELDS,
        orderBy: { fullName: 'asc' },
      });
      return {
        name: actor.name,
        kind: actor.kind,
        attendance: actor.enabledModules.includes('attendance'),
        results: actor.enabledModules.includes('evaluation'),
        students: await this.withPlacement(actor.organizationId!, students),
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
      const [shown] = await this.withPlacement(actor.organizationId!, [student]);
      return shown;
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

  /**
   * The organization's and branch's names and the current placement as text ("Junior › MPC ›
   * JEE Mains › JEE-A"), instead of ids. They are kept by the Tenant and Academic services.
   */
  private async withPlacement<T extends PortalStudent>(organizationId: string, students: T[]) {
    const [tree, organization, branches, years] = await Promise.all([
      this.academic.classTree(organizationId),
      this.tenant.organization(organizationId),
      this.academic.branches(organizationId, [...new Set(students.map((s) => s.branchId))]),
      this.academic.academicYears(
        organizationId,
        students.flatMap((s) => s.enrolments.map((e) => e.academicYearId)),
      ),
    ]);
    return students.map(({ enrolments, branchId, ...rest }) => {
      const current = enrolments[0];
      return {
        ...rest,
        organization: { name: organization.name },
        branch: { name: branches.find((b) => b.id === branchId)?.name ?? '' },
        placement: current
          ? {
              academicYear: years.find((y) => y.id === current.academicYearId)?.name ?? '',
              section: tree.label(current.classId),
              rollNo: current.rollNo,
            }
          : null,
      };
    });
  }
}
