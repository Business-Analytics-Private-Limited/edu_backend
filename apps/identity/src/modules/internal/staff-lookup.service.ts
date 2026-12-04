/**
 * STAFF LOOKUPS FOR OTHER SERVICES (ADR-0039, ADR-0040): who works at a branch. Attendance asks
 * through internal.controller.ts (IdentityClient), never reading these tables itself.
 *
 * Every method takes `db` from prisma.forOrganization(...).
 */
import { Injectable } from '@nestjs/common';
import type { Db } from '../../prisma/prisma.service';

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  roleNames: string[];
}

@Injectable()
export class StaffLookupService {
  /** Active staff with a role at the branch (people with only organization-wide roles are left out). */
  async atBranch(db: Db, organizationId: string, branchId: string): Promise<StaffMember[]> {
    const users = await db.user.findMany({
      where: {
        organizationId,
        kind: 'STAFF',
        status: 'ACTIVE',
        roles: { some: { branchId } },
      },
      select: {
        id: true,
        name: true,
        email: true,
        roles: { where: { branchId }, select: { role: { select: { name: true } } } },
      },
      orderBy: { name: 'asc' },
    });
    return users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      roleNames: [...new Set(u.roles.map((r) => r.role.name))],
    }));
  }

  /** The branches where a staff member has a role. */
  async branchesOf(db: Db, userId: string): Promise<string[]> {
    const roles = await db.userRole.findMany({
      where: { userId, branchId: { not: null } },
      select: { branchId: true },
    });
    return [...new Set(roles.map((r) => r.branchId!))];
  }

  /** One staff member of the organization, or null. */
  find(db: Db, organizationId: string, userId: string) {
    return db.user.findFirst({
      where: { id: userId, organizationId, kind: 'STAFF' },
      select: { id: true, name: true, email: true, status: true },
    });
  }
}
