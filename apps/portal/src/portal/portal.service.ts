/**
 * THE PORTAL SERVICE (ADR-0022, ADR-0040), for parents and students: only the students their login is linked to
 * (CurrentUser.studentIds), read-only.
 *
 *   me()            who is logged in and their students (a parent: all their children)
 *   student(id)     one student's profile: name, admission no, branch, current section
 *   attendance(id)  one student's attendance over a period (from the Attendance service)
 *   exams(id), examResult(id, examId), reportCard(id, examId)
 *                   results of LOCKED exams, and the report card PDF (with the Evaluation
 *                   module, ADR-0037). An exam still open is never shown: marks may change.
 *
 * Any other student id gives 404, exactly as if it didn't exist.
 */
import { StudentsClient } from '@app/common/clients/students.client';
import { AcademicClient } from '@app/common/clients/academic.client';
import { TenantClient } from '@app/common/clients/tenant.client';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@app/common/current-user';
import { AttendanceClient } from '@app/common/clients/attendance.client';
import { EvaluationClient } from '@app/common/clients/evaluation.client';
import { PortalLeaveDto } from '@app/common/dto/portal-leave.dto';
import { PortalRangeQuery } from '@app/common/dto/portal-range.dto';

type PortalStudent = {
  branchId: string;
  enrolments: { classId: string; rollNo: string | null; academicYearId: string }[];
};

@Injectable()
export class PortalService {
  constructor(
    private readonly evaluation: EvaluationClient,
    private readonly attendanceService: AttendanceClient,
    private readonly tenant: TenantClient,
    private readonly academic: AcademicClient,
    private readonly students: StudentsClient,
  ) {}

  async me(actor: CurrentUser) {
    // Students are kept by the Students service.
    const students = await this.students.portalStudents(actor.organizationId!, actor.studentIds);
    return {
      name: actor.name,
      kind: actor.kind,
      attendance: actor.enabledModules.includes('attendance'),
      results: actor.enabledModules.includes('evaluation'),
      students: await this.withPlacement(actor.organizationId!, students),
    };
  }

  async student(actor: CurrentUser, studentId: string) {
    this.checkLinked(actor, studentId);
    const [student] = await this.students.portalStudents(actor.organizationId!, [studentId], true);
    if (!student) throw new NotFoundException('Student not found');
    const [shown] = await this.withPlacement(actor.organizationId!, [student]);
    return shown;
  }

  attendance(actor: CurrentUser, studentId: string, query: PortalRangeQuery) {
    this.checkLinked(actor, studentId);
    if (!actor.enabledModules.includes('attendance')) {
      throw new ForbiddenException('Attendance is not switched on for your school');
    }
    // Kept by the Attendance service (ADR-0039): counts, days, leave requests and alerts.
    return this.attendanceService.forStudent(
      actor.organizationId!,
      studentId,
      query.from,
      query.to,
    );
  }

  /** A parent or student asks for leave (the Attendance module decides the rest). */
  requestLeave(actor: CurrentUser, studentId: string, dto: PortalLeaveDto) {
    this.checkLinked(actor, studentId);
    if (!actor.enabledModules.includes('attendance')) {
      throw new ForbiddenException('Attendance is not switched on for your school');
    }
    return this.attendanceService.requestLeave(actor, studentId, dto);
  }

  exams(actor: CurrentUser, studentId: string) {
    this.checkResults(actor, studentId);
    return this.evaluation.portalExams(actor.organizationId!, studentId);
  }

  examResult(actor: CurrentUser, studentId: string, examId: string) {
    this.checkResults(actor, studentId);
    return this.evaluation.portalResult(actor.organizationId!, studentId, examId);
  }

  /** The PDF of one exam, or of its consolidated report card (ADR-0043). */
  reportCard(actor: CurrentUser, studentId: string, examId: string, consolidated = false) {
    this.checkResults(actor, studentId);
    return this.evaluation.portalReportCard(actor.organizationId!, studentId, examId, consolidated);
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
        // The time zone tells the web app which day "today" is, and how to show times.
        organization: { name: organization.name, timeZone: organization.timeZone },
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
