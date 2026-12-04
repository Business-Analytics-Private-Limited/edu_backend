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
}
