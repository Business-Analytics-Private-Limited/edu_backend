/**
 * WHO IS CALLING: turns a login token into the CurrentUser (ADR-0040).
 *
 * The gateway asks this once per request (POST /internal/callers/resolve, caller.controller.ts)
 * and passes the answer to the service that handles the request:
 *
 * 1. checks the token's signature (JWT_SECRET) and expiry;
 * 2. checks that the token's login session hasn't ended (logout, password change; ADR-0028);
 * 3. loads the person from the database, so a deactivated user, a suspended organization or
 *    changed roles take effect without waiting for the token to expire (at most after the
 *    gateway's short cache, CALLER_CACHE_SECONDS).
 */
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { CurrentUser, JwtPayload } from '@app/common/current-user';
import { AcademicClient } from '@app/common/clients/academic.client';
import { StudentsClient } from '@app/common/clients/students.client';
import { TenantClient } from '@app/common/clients/tenant.client';
import { PrismaService } from '../../prisma/prisma.service';
import { ORG_ADMIN } from '../roles/predefined-roles';

@Injectable()
export class CallerService {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly tenant: TenantClient,
    private readonly academic: AcademicClient,
    private readonly students: StudentsClient,
  ) {}

  /** The person a login token belongs to; 401 when the token or its session is no good. */
  async resolve(token: string): Promise<CurrentUser> {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException();
    }
    return this.validate(payload);
  }

  private async validate(payload: JwtPayload): Promise<CurrentUser> {
    await this.checkSession(payload);
    if (payload.type === 'super_admin') {
      const admin = await this.prisma.superAdmin.findUnique({ where: { id: payload.sub } });
      if (!admin || !admin.isActive) throw new UnauthorizedException('Account is not active');
      return {
        type: 'super_admin',
        id: admin.id,
        name: admin.name,
        email: admin.email,
        sessionId: payload.sid,
        mustChangePassword: admin.mustChangePassword,
        twoFactor: admin.totpEnabled ? 'on' : admin.totpSecret ? 'pending' : 'off',
        organizationId: null,
        kind: null,
        studentIds: [],
        roleNames: [],
        permissions: [],
        grants: [],
        isOrganizationAdmin: false,
        enabledModules: [],
      };
    }

    // An organization user: load the user, their roles and their organization's modules.
    const user = await this.prisma.forAllOrganizations((db) =>
      db.user.findUnique({
        where: { id: payload.sub },
        include: { roles: { include: { role: true } } },
      }),
    );
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException('Account is not active');
    // The organization's status and modules are kept by the Tenant service.
    const organization = await this.tenant.organization(user.organizationId);
    if (organization.status !== 'ACTIVE') {
      throw new UnauthorizedException('Your organization is suspended');
    }
    const enabledModules = organization.enabledModules;
    if (user.kind !== 'STAFF') {
      // A portal login: no roles, no permissions; only the linked students.
      return {
        type: 'user',
        id: user.id,
        name: user.name,
        email: user.email,
        sessionId: payload.sid,
        mustChangePassword: user.mustChangePassword,
        twoFactor: null,
        organizationId: user.organizationId,
        kind: user.kind === 'PARENT' ? 'parent' : 'student',
        // A parent sees the guardian's children: the links are kept by the Students service.
        studentIds:
          user.kind === 'PARENT'
            ? await this.students.guardianStudentIds(user.organizationId, user.guardianId!)
            : [user.studentId!],
        roleNames: [],
        permissions: [],
        grants: [],
        isOrganizationAdmin: false,
        enabledModules,
      };
    }
    // Roles at an inactive branch give no access (ADR-0026).
    // Branches belong to the Academic service.
    const branchIds = [...new Set(user.roles.map((r) => r.branchId).filter((id) => id !== null))];
    const inactive = new Set(
      branchIds.length
        ? (await this.academic.branches(user.organizationId, branchIds))
            .filter((b) => b.status === 'INACTIVE')
            .map((b) => b.id)
        : [],
    );
    const roles = user.roles.filter((r) => !r.branchId || !inactive.has(r.branchId));
    return {
      type: 'user',
      id: user.id,
      name: user.name,
      email: user.email,
      sessionId: payload.sid,
      mustChangePassword: user.mustChangePassword,
      twoFactor: null,
      organizationId: user.organizationId,
      kind: 'staff',
      studentIds: [],
      roleNames: [...new Set(roles.map((r) => r.role.name))],
      // A user with several roles may do everything any of them allows (each in its own place).
      permissions: [...new Set(roles.flatMap((r) => r.role.permissions))],
      grants: roles.map((r) => ({
        roleName: r.role.name,
        permissions: r.role.permissions,
        branchId: r.branchId,
      })),
      isOrganizationAdmin: roles.some((r) => r.role.templateKey === ORG_ADMIN && !r.branchId),
      enabledModules,
    };
  }

  /** The token's session must exist, belong to this person, and not have ended or expired. */
  private async checkSession(payload: JwtPayload) {
    const session = payload.sid
      ? await this.prisma.loginSession.findUnique({ where: { id: payload.sid } })
      : null;
    const owner = payload.type === 'super_admin' ? session?.superAdminId : session?.userId;
    if (!session || owner !== payload.sub || session.endedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Your session has ended; please log in again');
    }
  }
}
