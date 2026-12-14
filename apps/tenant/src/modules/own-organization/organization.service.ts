/**
 * The organization's own area: its details and settings, and the dashboard.
 *
 * Every query runs in forOrganization(organizationId) AND filters by organizationId, so a user
 * only ever sees their own organization's data. (Branches: Academic service.)
 */
import { Injectable } from '@nestjs/common';
import { AuditService } from '@app/common/audit/audit.service';
import { AcademicClient } from '@app/common/clients/academic.client';
import { IdentityClient } from '@app/common/clients/identity.client';
import { StudentsClient } from '@app/common/clients/students.client';
import type { CurrentUser } from '@app/common/current-user';
import { PRESETS } from '@app/common/organization-types';
import { assertCan } from '@app/common/scope';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateOwnOrganizationDto } from './dto/organization.dto';

@Injectable()
export class OrganizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly identity: IdentityClient,
    private readonly academic: AcademicClient,
    private readonly students: StudentsClient,
  ) {}

  /** Details, type, settings and the switched-on modules. */
  getOwn(organizationId: string) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const organization = await db.organization.findUniqueOrThrow({
        where: { id: organizationId },
        include: { modules: { where: { enabled: true }, include: { module: true } } },
      });
      const { modules, ...rest } = organization;
      return {
        ...rest,
        yearLevel: PRESETS[organization.type].yearLevel,
        modules: modules.map((m) => ({ key: m.module.key, name: m.module.name })),
      };
    });
  }

  /** The settings screens need, for any staff user: no contact details, no modules. */
  getSettings(organizationId: string) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const organization = await db.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: {
          id: true,
          name: true,
          code: true,
          type: true,
          levelNames: true,
          weeklyOffDays: true,
          timeZone: true,
          admissionNumbering: true,
          admissionNoPattern: true,
        },
      });
      return { ...organization, yearLevel: PRESETS[organization.type].yearLevel };
    });
  }

  updateOwn(organizationId: string, dto: UpdateOwnOrganizationDto, actor: CurrentUser) {
    assertCan(actor, 'platform.organization.update', {});
    return this.prisma.forOrganization(organizationId, async (db) => {
      const organization = await db.organization.update({
        where: { id: organizationId },
        data: dto,
      });
      await this.audit.log(db, actor, {
        action: 'update',
        entity: 'organization',
        entityId: organizationId,
        details: { ...dto },
      });
      return organization;
    });
  }

  /**
   * Numbers for the dashboard: for the whole organization, or, for someone whose roles all
   * apply to branches, only for those branches. The numbers come from the services that keep
   * the data (Identity: users and roles; Academic: branches; Students: students).
   */
  async dashboard(organizationId: string, actor: CurrentUser) {
    const wholeOrganization = actor.grants.some((g) => !g.branchId);
    const branchIds = wholeOrganization
      ? null
      : ([...new Set(actor.grants.map((g) => g.branchId).filter(Boolean))] as string[]);
    const withStudents = actor.enabledModules.includes('students');

    const [people, branches, students] = await Promise.all([
      this.identity.dashboard(organizationId, branchIds),
      this.academic.branches(organizationId, branchIds ?? undefined),
      withStudents ? this.students.dashboard(organizationId, branchIds) : null,
    ]);
    // branches = the active ones; closed ones are counted separately (ADR-0026).
    return {
      branches: branches.filter((b) => b.status === 'ACTIVE').length,
      inactiveBranches: branches.filter((b) => b.status === 'INACTIVE').length,
      users: people.users,
      activeUsers: people.activeUsers,
      roles: people.roles,
      students,
    };
  }
}
