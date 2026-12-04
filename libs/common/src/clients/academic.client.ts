/**
 * Calls to the Academic service: branches, academic years and the academic structure
 * (ADR-0030, ADR-0040).
 */
import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '../current-user';
import { ServiceClient } from './service-client';
import type { OrganizationType } from './tenant.client';

export interface BranchInfo {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  status: 'ACTIVE' | 'INACTIVE';
}

@Injectable()
export class AcademicClient {
  constructor(private readonly client: ServiceClient) {}

  /** Branches of an organization (all, or these ids). */
  branches(organizationId: string, ids?: string[]): Promise<BranchInfo[]> {
    return this.client.get<BranchInfo[]>(
      'academic',
      `/internal/organizations/${organizationId}/branches`,
      { query: { ids } },
    );
  }

  /** One branch: 404 "Branch not found" when it isn't the organization's. */
  branch(organizationId: string, branchId: string): Promise<BranchInfo> {
    return this.client.get<BranchInfo>(
      'academic',
      `/internal/organizations/${organizationId}/branches/${branchId}`,
    );
  }

  /** A new organization's built-in structure and its branches. */
  setupOrganization(
    organizationId: string,
    setup: { type: OrganizationType; branches: { name: string; code: string }[] },
    as: CurrentUser,
  ) {
    return this.client.post<void>('academic', `/internal/organizations/${organizationId}/setup`, {
      as,
      body: setup,
    });
  }

  /** Undoes setupOrganization when creating the organization failed later on. */
  removeOrganization(organizationId: string) {
    return this.client.delete<void>('academic', `/internal/organizations/${organizationId}`);
  }

  /**
   * Before an organization's type changes: refused (400) once it has a structure or students;
   * otherwise the built-in structure is replaced by the new type's.
   */
  changeType(organizationId: string, type: OrganizationType, as: CurrentUser) {
    return this.client.post<void>(
      'academic',
      `/internal/organizations/${organizationId}/change-type`,
      { as, body: { type } },
    );
  }

  /** Branches and sections of one organization (super admin's organization page). */
  organizationSummary(organizationId: string) {
    return this.client.get<{
      branches: Pick<BranchInfo, 'id' | 'name' | 'code' | 'status'>[];
      classes: number;
    }>('academic', `/internal/organizations/${organizationId}/summary`);
  }

  /** Number of branches per organization. */
  branchCounts(organizationIds: string[]) {
    return this.client.get<Record<string, number>>(
      'academic',
      '/internal/organizations/branch-counts',
      { query: { ids: organizationIds } },
    );
  }

  /** Branches of every organization together (super admin dashboard). */
  async branchTotal(): Promise<number> {
    const { branches } = await this.client.get<{ branches: number }>('academic', '/internal/stats');
    return branches;
  }
}
