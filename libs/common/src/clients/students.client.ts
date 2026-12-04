/**
 * Calls to the Students service: students, guardians and their placements (ADR-0040).
 */
import { Injectable } from '@nestjs/common';
import { ServiceClient } from './service-client';

@Injectable()
export class StudentsClient {
  constructor(private readonly client: ServiceClient) {}

  /** The students a guardian is linked to (a parent's portal login sees them). */
  guardianStudentIds(organizationId: string, guardianId: string): Promise<string[]> {
    return this.client.get<string[]>(
      'students',
      `/internal/organizations/${organizationId}/guardians/${guardianId}/student-ids`,
    );
  }

  /** Current and outgoing students, of the whole organization or of these branches. */
  dashboard(organizationId: string, branchIds: string[] | null) {
    return this.client.get<{ current: number; outgoing: number }>(
      'students',
      `/internal/organizations/${organizationId}/dashboard`,
      { query: { branchIds: branchIds ?? undefined, wholeOrganization: branchIds === null } },
    );
  }

  /**
   * How much of the Students service's data uses an academic record, before Academic deletes
   * or closes it: students (any status) and current students of the organization or of a
   * branch, and placements in an academic year or a class.
   */
  usage(
    organizationId: string,
    of: { branchId?: string; academicYearId?: string; classId?: string } = {},
  ) {
    return this.client.get<StudentsUsage>(
      'students',
      `/internal/organizations/${organizationId}/usage`,
      { query: of },
    );
  }

  /** Current (ACTIVE) students per branch, { branchId: count }. */
  currentPerBranch(organizationId: string) {
    return this.client.get<Record<string, number>>(
      'students',
      `/internal/organizations/${organizationId}/current-per-branch`,
    );
  }

  // --- Lookups (Attendance, Evaluation, Portal; student-lookup.service.ts in Students) ---------

  private lookup<T>(organizationId: string, name: string, body: object): Promise<T> {
    return this.client.post<T>(
      'students',
      `/internal/organizations/${organizationId}/lookups/${name}`,
      { body },
    );
  }

  /** The students placed in a section on a day, in roll number order. */
  placedIn(organizationId: string, classId: string, academicYearId: string, date: Date) {
    return this.lookup<PlacedStudent[]>(organizationId, 'placed-in', {
      classId,
      academicYearId,
      date: isoDay(date),
    });
  }

  /** How many students each section of a branch has on a day. */
  async countsBySection(
    organizationId: string,
    branchId: string,
    academicYearId: string,
    date: Date,
  ): Promise<Map<string, number>> {
    const counts = await this.lookup<Record<string, number>>(organizationId, 'counts-by-section', {
      branchId,
      academicYearId,
      date: isoDay(date),
    });
    return new Map(Object.entries(counts));
  }

  /** How many students each section of some branches has on a day. */
  countsAtBranches(
    organizationId: string,
    branchIds: string[],
    academicYearId: string,
    date: Date,
  ) {
    return this.lookup<{ branchId: string; classId: string; count: number }[]>(
      organizationId,
      'counts-at-branches',
      { branchIds, academicYearId, date: isoDay(date) },
    );
  }

  /** Where a student was placed on a day, or null. */
  async placementOn(organizationId: string, studentId: string, date: Date) {
    const { placement } = await this.lookup<{
      placement: { classId: string; branchId: string; academicYearId: string } | null;
    }>(organizationId, 'placement-on', { studentId, date: isoDay(date) });
    return placement;
  }

  /** One student of the organization (any status), or null. */
  async find(organizationId: string, studentId: string): Promise<StudentSummary | null> {
    const { student } = await this.lookup<{ student: StudentSummary | null }>(
      organizationId,
      'find',
      { studentId },
    );
    return student;
  }

  /** Students by id: name, admission number, branch. */
  many(organizationId: string, studentIds: string[]) {
    if (!studentIds.length) return Promise.resolve([] as Omit<StudentSummary, 'status'>[]);
    return this.lookup<Omit<StudentSummary, 'status'>[]>(organizationId, 'many', {
      studentIds: [...new Set(studentIds)],
    });
  }

  /** Students by admission number; `ignoreCase` for numbers typed by hand. */
  byAdmissionNos(organizationId: string, admissionNos: string[], ignoreCase = false) {
    if (!admissionNos.length) return Promise.resolve([] as StudentSummary[]);
    return this.lookup<StudentSummary[]>(organizationId, 'by-admission-nos', {
      admissionNos: [...new Set(admissionNos)],
      ignoreCase,
    });
  }

  /** The latest roll number of each student in a section. */
  async rollNos(
    organizationId: string,
    classId: string,
    studentIds: string[],
  ): Promise<Map<string, string | null>> {
    if (!studentIds.length) return new Map();
    const rolls = await this.lookup<Record<string, string | null>>(organizationId, 'roll-nos', {
      classId,
      studentIds: [...new Set(studentIds)],
    });
    return new Map(Object.entries(rolls));
  }

  /** Current students of some branches (null = all), with their section on a day. */
  activeAt(organizationId: string, branchIds: string[] | null, date: Date) {
    return this.lookup<
      {
        id: string;
        fullName: string;
        admissionNo: string;
        branchId: string;
        classId: string | null;
        rollNo: string | null;
      }[]
    >(organizationId, 'active-at', { branchIds, date: isoDay(date) });
  }

  /** Guardians' phone numbers and emails, primary first, for alerts. */
  async contactsOf(
    organizationId: string,
    studentIds: string[],
  ): Promise<Map<string, { phone: string | null; email: string | null }>> {
    if (!studentIds.length) return new Map();
    const contacts = await this.lookup<
      Record<string, { phone: string | null; email: string | null }>
    >(organizationId, 'contacts', { studentIds: [...new Set(studentIds)] });
    return new Map(Object.entries(contacts));
  }

  /** Placements in some sections of a year overlapping a date range, oldest first. */
  placementsDuring(
    organizationId: string,
    academicYearId: string,
    classIds: string[],
    from: Date,
    to: Date,
  ) {
    if (!classIds.length) return Promise.resolve([] as Placement[]);
    return this.lookup<Placement[]>(organizationId, 'placements-during', {
      academicYearId,
      classIds,
      from: isoDay(from),
      to: isoDay(to),
    });
  }

  /** Students as the portal shows them, with their latest placement (and guardians). */
  portalStudents(organizationId: string, studentIds: string[], withGuardians = false) {
    if (!studentIds.length) return Promise.resolve([] as PortalStudent[]);
    return this.lookup<PortalStudent[]>(organizationId, 'portal-students', {
      studentIds,
      withGuardians,
    });
  }
}

/** The answer of StudentsClient.usage. */
export interface StudentsUsage {
  /** Students, of any status (with branchId: at that branch). */
  students: number;
  /** Current (ACTIVE) students (with branchId: at that branch). */
  currentStudents: number;
  /** Placements in the academic year or the class (0 when neither is given). */
  enrolments: number;
}

export interface PlacedStudent {
  studentId: string;
  fullName: string;
  admissionNo: string;
  rollNo: string | null;
}

export interface StudentSummary {
  id: string;
  fullName: string;
  admissionNo: string;
  branchId: string;
  status: 'ACTIVE' | 'TRANSFERRED' | 'DISCONTINUED' | 'COMPLETED';
}

/** A student's placement, with their name (an exam's participants). */
export interface Placement {
  studentId: string;
  admissionNo: string;
  fullName: string;
  rollNo: string | null;
  classId: string;
  branchId: string;
}

/** A student as the portal shows them. */
export interface PortalStudent {
  id: string;
  fullName: string;
  surname: string | null;
  admissionNo: string;
  dateOfBirth: string | null;
  status: string;
  branchId: string;
  enrolments: { rollNo: string | null; classId: string; academicYearId: string }[];
  guardians?: {
    relation: string;
    isPrimary: boolean;
    guardian: { fullName: string; phone: string | null };
  }[];
}

const isoDay = (date: Date) => date.toISOString().slice(0, 10);
