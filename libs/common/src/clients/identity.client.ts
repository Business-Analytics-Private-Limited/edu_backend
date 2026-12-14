/**
 * Calls to the Identity service: logins, users, roles and portal logins (ADR-0040).
 */
import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '../current-user';
import { ServiceClient } from './service-client';

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  roleNames: string[];
}

export interface PortalLogin {
  id: string;
  name: string;
  email: string;
  kind: 'PARENT' | 'STUDENT';
  status: 'ACTIVE' | 'INACTIVE';
  studentId: string | null;
  guardianId: string | null;
}

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  status: string;
  lastLoginAt: string | null;
}

@Injectable()
export class IdentityClient {
  constructor(private readonly client: ServiceClient) {}

  // --- Organizations (for the Tenant service) ---------------------------------------------------

  /** A new organization's predefined roles and its first admin. */
  setupOrganization(
    organizationId: string,
    admin: { name: string; email: string; password: string },
    as: CurrentUser,
  ) {
    return this.client.post<{ admin: { id: string; name: string; email: string } }>(
      'identity',
      `/internal/organizations/${organizationId}/setup`,
      { as, body: { admin } },
    );
  }

  /** Undoes setupOrganization when creating the organization failed later on. */
  removeOrganization(organizationId: string) {
    return this.client.delete<void>('identity', `/internal/organizations/${organizationId}`);
  }

  async emailInUse(email: string): Promise<boolean> {
    const { inUse } = await this.client.get<{ inUse: boolean }>('identity', '/internal/emails', {
      query: { email },
    });
    return inUse;
  }

  /** Users, roles and admins of one organization (super admin's organization page). */
  organizationSummary(organizationId: string) {
    return this.client.get<{ users: number; roles: number; admins: UserSummary[] }>(
      'identity',
      `/internal/organizations/${organizationId}/summary`,
    );
  }

  /** Number of users per organization. */
  userCounts(organizationIds: string[]) {
    return this.client.get<Record<string, number>>('identity', '/internal/organizations/users', {
      query: { ids: organizationIds },
    });
  }

  /** Staff users of every organization together (super admin dashboard). */
  async staffTotal(): Promise<number> {
    const { staff } = await this.client.get<{ staff: number }>('identity', '/internal/stats');
    return staff;
  }

  /** Staff numbers for an organization's dashboard: all, or only those with roles at branches. */
  dashboard(organizationId: string, branchIds: string[] | null) {
    return this.client.get<{ users: number; activeUsers: number; roles: number }>(
      'identity',
      `/internal/organizations/${organizationId}/dashboard`,
      { query: { branchIds: branchIds ?? undefined, wholeOrganization: branchIds === null } },
    );
  }

  /** How many roles are given at a branch (a branch with roles can't be deleted). */
  async rolesAtBranch(organizationId: string, branchId: string): Promise<number> {
    const { count } = await this.client.get<{ count: number }>(
      'identity',
      `/internal/organizations/${organizationId}/branches/${branchId}/roles`,
    );
    return count;
  }

  // --- Staff (for Attendance and others) ---------------------------------------------------------

  /** Active staff with a role at the branch (organization-wide roles are left out). */
  staffAtBranch(organizationId: string, branchId: string): Promise<StaffMember[]> {
    return this.client.get<StaffMember[]>(
      'identity',
      `/internal/organizations/${organizationId}/staff`,
      { query: { branchId } },
    );
  }

  /** The branches where a staff member has a role. */
  staffBranches(organizationId: string, userId: string): Promise<string[]> {
    return this.client.get<string[]>(
      'identity',
      `/internal/organizations/${organizationId}/staff/${userId}/branches`,
    );
  }

  /** One staff member of the organization, or null. */
  async findStaff(organizationId: string, userId: string) {
    const found = await this.client.get<{
      staff: { id: string; name: string; email: string; status: string } | null;
    }>('identity', `/internal/organizations/${organizationId}/staff/${userId}`);
    return found.staff;
  }

  /** Names of users by id. */
  async userNames(organizationId: string, ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (!unique.length) return new Map();
    const rows = await this.client.get<{ id: string; name: string }[]>(
      'identity',
      `/internal/organizations/${organizationId}/user-names`,
      { query: { ids: unique } },
    );
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  // --- Portal logins (for Students) -------------------------------------------------------------

  createPortalLogin(
    organizationId: string,
    login: {
      kind: 'PARENT' | 'STUDENT';
      studentId?: string;
      guardianId?: string;
      name: string;
      email: string;
      password: string;
    },
    as: CurrentUser,
  ) {
    return this.client.post<PortalLogin>(
      'identity',
      `/internal/organizations/${organizationId}/portal-logins`,
      { as, body: login },
    );
  }

  /** Portal logins of these students and guardians. */
  portalLogins(organizationId: string, link: { studentIds?: string[]; guardianIds?: string[] }) {
    if (!link.studentIds?.length && !link.guardianIds?.length) {
      return Promise.resolve([] as PortalLogin[]);
    }
    return this.client.get<PortalLogin[]>(
      'identity',
      `/internal/organizations/${organizationId}/portal-logins`,
      { query: { studentIds: link.studentIds, guardianIds: link.guardianIds } },
    );
  }

  deletePortalLogin(organizationId: string, userId: string, as: CurrentUser) {
    return this.client.delete<void>(
      'identity',
      `/internal/organizations/${organizationId}/portal-logins/${userId}`,
      { as },
    );
  }

  /** Switches off the portal logins of these students and guardians; returns how many. */
  async deactivatePortalLogins(
    organizationId: string,
    link: { studentIds: string[]; guardianIds: string[] },
  ): Promise<number> {
    const { count } = await this.client.post<{ count: number }>(
      'identity',
      `/internal/organizations/${organizationId}/portal-logins/deactivate`,
      { body: link },
    );
    return count;
  }
}
