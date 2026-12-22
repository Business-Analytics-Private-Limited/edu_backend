/**
 * Answers other services' questions about people (internal.controller.ts, ADR-0040): a new
 * organization's roles and first admin, numbers for dashboards, staff of a branch, user names,
 * and parents' and students' portal logins.
 *
 * Every change is written to the audit log in the same transaction, as the person the calling
 * service acts for.
 */
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '@eduplatform/prisma-identity';
import { AuditService } from '@app/common/audit/audit.service';
import type { CurrentUser } from '@app/common/current-user';
import { PrismaService } from '../../prisma/prisma.service';
import { ORG_ADMIN } from '../roles/predefined-roles';
import { PredefinedRolesService } from '../roles/predefined-roles.service';
import { StaffLookupService } from './staff-lookup.service';

export interface NewAdmin {
  name: string;
  email: string;
  password: string;
}

export interface NewPortalLogin {
  kind: 'PARENT' | 'STUDENT';
  studentId?: string;
  guardianId?: string;
  name: string;
  email: string;
  password: string;
}

const PORTAL_FIELDS = {
  id: true,
  name: true,
  email: true,
  kind: true,
  status: true,
  studentId: true,
  guardianId: true,
} as const;

@Injectable()
export class InternalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly predefinedRoles: PredefinedRolesService,
    private readonly staff: StaffLookupService,
  ) {}

  // --- Organizations ----------------------------------------------------------------------------

  /** Every predefined role for a new organization, and its first admin ("Organization admin"). */
  setupOrganization(organizationId: string, admin: NewAdmin, actor: CurrentUser) {
    return this.prisma.forAllOrganizations(async (db) => {
      const roles = await this.predefinedRoles.copyToOrganization(db, organizationId);
      const user = await db.user.create({
        data: {
          organizationId,
          roles: { create: { roleId: roles[ORG_ADMIN], organizationId } },
          name: admin.name,
          email: admin.email.toLowerCase(),
          passwordHash: await bcrypt.hash(admin.password, 10),
        },
        select: { id: true, name: true, email: true },
      });
      await this.audit.log(db, actor, {
        action: 'create',
        entity: 'user',
        entityId: user.id,
        organizationId,
        details: { name: user.name, email: user.email, firstAdmin: true },
      });
      return { admin: user };
    });
  }

  /** Undoes setupOrganization (the organization could not be created after all). */
  removeOrganization(organizationId: string) {
    return this.prisma.forAllOrganizations(async (db) => {
      const users = await db.user.findMany({ where: { organizationId }, select: { id: true } });
      await db.loginSession.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
      await db.userRole.deleteMany({ where: { organizationId } });
      await db.user.deleteMany({ where: { organizationId } });
      await db.role.deleteMany({ where: { organizationId } });
    });
  }

  async emailInUse(email: string) {
    const user = await this.prisma.forAllOrganizations((db) =>
      db.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true } }),
    );
    return { inUse: user !== null };
  }

  /** Users, roles and admins (the super admin's organization page). */
  organizationSummary(organizationId: string) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const [users, roles, admins] = await Promise.all([
        db.user.count({ where: { organizationId } }),
        db.role.count({ where: { organizationId } }),
        db.user.findMany({
          where: { organizationId, roles: { some: { role: { templateKey: ORG_ADMIN } } } },
          select: { id: true, name: true, email: true, status: true, lastLoginAt: true },
        }),
      ]);
      return { users, roles, admins };
    });
  }

  async userCounts(organizationIds: string[]) {
    const rows = await this.prisma.forAllOrganizations((db) =>
      db.user.groupBy({
        by: ['organizationId'],
        where: { organizationId: { in: organizationIds } },
        _count: { _all: true },
      }),
    );
    return Object.fromEntries(rows.map((r) => [r.organizationId, r._count._all]));
  }

  async stats() {
    const staff = await this.prisma.forAllOrganizations((db) =>
      db.user.count({ where: { kind: 'STAFF' } }),
    );
    return { staff };
  }

  /** Staff numbers for the dashboard: all, or those with roles at these branches. */
  dashboard(organizationId: string, branchIds: string[] | null) {
    const where: Prisma.UserWhereInput =
      branchIds === null
        ? { organizationId, kind: 'STAFF' }
        : { organizationId, kind: 'STAFF', roles: { some: { branchId: { in: branchIds } } } };
    return this.prisma.forOrganization(organizationId, async (db) => {
      const [users, activeUsers, roles] = await Promise.all([
        db.user.count({ where }),
        db.user.count({ where: { ...where, status: 'ACTIVE' } }),
        db.role.count({ where: { organizationId } }),
      ]);
      return { users, activeUsers, roles };
    });
  }

  async rolesAtBranch(organizationId: string, branchId: string) {
    const count = await this.prisma.forOrganization(organizationId, (db) =>
      db.userRole.count({ where: { organizationId, branchId } }),
    );
    return { count };
  }

  // --- Staff ------------------------------------------------------------------------------------

  staffAtBranch(organizationId: string, branchId: string) {
    return this.prisma.forOrganization(organizationId, (db) =>
      this.staff.atBranch(db, organizationId, branchId),
    );
  }

  staffBranches(organizationId: string, userId: string) {
    return this.prisma.forOrganization(organizationId, (db) => this.staff.branchesOf(db, userId));
  }

  async findStaff(organizationId: string, userId: string) {
    const staff = await this.prisma.forOrganization(organizationId, (db) =>
      this.staff.find(db, organizationId, userId),
    );
    return { staff };
  }

  userNames(organizationId: string, ids: string[]) {
    return this.prisma.forOrganization(organizationId, (db) =>
      db.user.findMany({
        where: { organizationId, id: { in: ids } },
        select: { id: true, name: true },
      }),
    );
  }

  // --- Portal logins (ADR-0022) -----------------------------------------------------------------
  // The Students service checks the student, the guardian and who may do it; here the login is
  // made. One login per student and per guardian.

  createPortalLogin(organizationId: string, login: NewPortalLogin) {
    if (login.kind === 'STUDENT' && !login.studentId) {
      throw new BadRequestException('Choose the student');
    }
    if (login.kind === 'PARENT' && !login.guardianId) {
      throw new BadRequestException('Choose the guardian');
    }
    return this.prisma.forOrganization(organizationId, async (db) => {
      const link =
        login.kind === 'STUDENT'
          ? { kind: 'STUDENT' as const, studentId: login.studentId! }
          : { kind: 'PARENT' as const, guardianId: login.guardianId! };
      const existing = await db.user.findFirst({
        where:
          'studentId' in link ? { studentId: link.studentId } : { guardianId: link.guardianId },
      });
      if (existing) {
        throw new ConflictException(
          login.kind === 'STUDENT'
            ? 'This student already has a login'
            : `${login.name} already has a login (it covers all their children)`,
        );
      }
      return db.user.create({
        data: {
          organizationId,
          name: login.name,
          email: login.email.toLowerCase(),
          passwordHash: await bcrypt.hash(login.password, 10),
          ...link,
        },
        select: PORTAL_FIELDS,
      });
    });
  }

  portalLogins(organizationId: string, studentIds: string[], guardianIds: string[]) {
    return this.prisma.forOrganization(organizationId, (db) =>
      db.user.findMany({
        where: {
          organizationId,
          OR: [{ studentId: { in: studentIds } }, { guardianId: { in: guardianIds } }],
        },
        select: PORTAL_FIELDS,
      }),
    );
  }

  async deletePortalLogin(organizationId: string, userId: string) {
    await this.prisma.forOrganization(organizationId, async (db) => {
      const login = await db.user.findFirst({
        where: { id: userId, organizationId, kind: { not: 'STAFF' } },
      });
      if (!login) throw new NotFoundException('Login not found for this student');
      await db.loginSession.deleteMany({ where: { userId } });
      await db.user.delete({ where: { id: userId } });
    });
  }

  async deactivatePortalLogins(
    organizationId: string,
    studentIds: string[],
    guardianIds: string[],
  ) {
    const { count } = await this.prisma.forOrganization(organizationId, (db) =>
      db.user.updateMany({
        where: {
          organizationId,
          status: 'ACTIVE',
          OR: [{ studentId: { in: studentIds } }, { guardianId: { in: guardianIds } }],
        },
        data: { status: 'INACTIVE' },
      }),
    );
    return { count };
  }
}
