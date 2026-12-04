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
