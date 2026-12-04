/**
 * BRANCHES (ADR-0030): an organization's places. The organization's users list and rename them;
 * only the super admin adds, closes, reopens and deletes them. Other services ask about
 * branches through the internal endpoints (internal-branches.controller.ts).
 *
 * Every change is written to the audit log in the same transaction.
 */
import { StudentsClient } from '@app/common/clients/students.client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@eduplatform/prisma-academic';
import { AuditService } from '@app/common/audit/audit.service';
import { IdentityClient } from '@app/common/clients/identity.client';
import { TenantClient } from '@app/common/clients/tenant.client';
import type { CurrentUser } from '@app/common/current-user';
import { CreateBranchDto } from '@app/common/dto/create-branch.dto';
import type { OrganizationType } from '@app/common/organization-types';
import { assertCan, can, reachOf } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { giveBranchAllGroups } from '../academic/branch-groups';
import { ensurePresets } from '../academic/structure.service';
import { UpdateBranchDto } from './dto/branch.dto';
import { findBranch } from './places-in-use';

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly tenant: TenantClient,
    private readonly identity: IdentityClient,
    private readonly students: StudentsClient,
  ) {}

  // --- The organization's users -----------------------------------------------------------------

  /** The branches the user may see, with their number of current students. */
  listBranches(organizationId: string, actor: CurrentUser) {
    const reach = reachOf(actor, 'platform.branch.view');
    const where: Prisma.BranchWhereInput = reach.everywhere
      ? { organizationId }
      : { organizationId, id: { in: reach.branchIds } };
    return this.prisma.forOrganization(organizationId, async (db) => {
      const branches = await db.branch.findMany({ where, orderBy: { name: 'asc' } });
      // Students are kept by the Students service.
      const counts = await this.students.currentPerBranch(organizationId);
      return branches.map((b) => ({ ...b, students: counts[b.id] ?? 0 }));
    });
  }

  getBranch(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const branch = await findBranch(db, organizationId, id);
      // Not allowed to see it: as if it didn't exist.
      if (!can(actor, 'platform.branch.view', { branchId: id })) {
        throw new NotFoundException('Branch not found');
      }
      return branch;
    });
  }

  updateBranch(organizationId: string, id: string, dto: UpdateBranchDto, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      await findBranch(db, organizationId, id);
      const place = { branchId: id };
      assertCan(actor, 'platform.branch.update', place);
      const branch = await db.branch.update({ where: { id }, data: { name: dto.name } });
      await this.audit.log(db, actor, {
        action: 'update',
        entity: 'branch',
        entityId: id,
        ...place,
        details: { ...dto },
      });
      return branch;
    });
  }

  // --- The super admin --------------------------------------------------------------------------

  async addBranch(organizationId: string, dto: CreateBranchDto, actor: CurrentUser) {
    const organization = await this.tenant.organization(organizationId); // 404 if none
    return this.prisma.forAllOrganizations((db) => this.createBranch(db, organization, dto, actor));
  }

  /**
   * Closes a branch (ADR-0026): its records stay, nothing new happens there, and roles given
   * there stop working. Refused while current students study there.
   */
  deactivateBranch(organizationId: string, branchId: string, actor: CurrentUser) {
    return this.setBranchStatus(organizationId, branchId, 'INACTIVE', actor);
  }

  activateBranch(organizationId: string, branchId: string, actor: CurrentUser) {
    return this.setBranchStatus(organizationId, branchId, 'ACTIVE', actor);
  }

  /** Deletes a branch that is still empty (e.g. added by mistake); anything else is closed instead. */
  async deleteBranch(organizationId: string, branchId: string, actor: CurrentUser) {
    // Roles are kept by the Identity service.
    if ((await this.identity.rolesAtBranch(organizationId, branchId)) > 0) {
      await this.prisma.forAllOrganizations((db) => findBranch(db, organizationId, branchId));
      throw new BadRequestException(
        'Some users still have roles at this branch; take those roles away first',
      );
    }
    return this.prisma.forAllOrganizations(async (db) => {
      const branch = await findBranch(db, organizationId, branchId);
      const [sections, { students }, holidays] = await Promise.all([
        db.class.count({ where: { branchId } }),
        this.students.usage(organizationId, { branchId }),
        db.holiday.count({ where: { branchId } }),
      ]);
      if (sections + students + holidays > 0) {
        throw new BadRequestException(
          'Only an empty branch can be deleted (no sections, students or holidays); deactivate it instead',
        );
      }
      await db.branch.delete({ where: { id: branchId } });
      await this.audit.log(db, actor, {
        action: 'delete',
        entity: 'branch',
        entityId: branchId,
        organizationId,
        details: { name: branch.name, code: branch.code },
      });
      return { deleted: true };
    });
  }

  // --- For other services (internal) ------------------------------------------------------------

  branches(organizationId: string, ids?: string[]) {
    return this.prisma.forOrganization(organizationId, (db) =>
      db.branch.findMany({
        where: { organizationId, ...(ids && { id: { in: ids } }) },
        orderBy: { name: 'asc' },
      }),
    );
  }

  branch(organizationId: string, branchId: string) {
    return this.prisma.forOrganization(organizationId, (db) =>
      findBranch(db, organizationId, branchId),
    );
  }

  /** A new organization's built-in structure and branches (called by the Tenant service). */
  setupOrganization(
    organizationId: string,
    type: OrganizationType,
    branches: CreateBranchDto[],
    actor: CurrentUser,
  ) {
    const organization = { id: organizationId, type };
    return this.prisma.forAllOrganizations(async (db) => {
      await ensurePresets(db, organization);
      for (const item of branches) await this.createBranch(db, organization, item, actor);
    });
  }

  /** Undoes setupOrganization (the organization could not be created after all). */
  removeOrganization(organizationId: string) {
    return this.prisma.forAllOrganizations(async (db) => {
      await db.branchGroup.deleteMany({ where: { organizationId } });
      await db.class.deleteMany({ where: { organizationId } });
      await db.branch.deleteMany({ where: { organizationId } });
    });
  }

  /**
   * Before the type changes: the structure follows the type, so it may only change while
   * there is nothing to fit. Then the built-in structure is replaced by the new type's.
   */
  changeType(organizationId: string, type: OrganizationType) {
    return this.prisma.forAllOrganizations(async (db) => {
      const built = await db.class.count({ where: { organizationId, builtIn: false } });
      const { students } = await this.students.usage(organizationId);
      if (built + students > 0) {
        throw new BadRequestException(
          'The type can only change while the organization has no academic structure and no students',
        );
      }
      await db.class.deleteMany({ where: { organizationId, branchId: null } });
      await ensurePresets(db, { id: organizationId, type });
    });
  }

  /** Branches and number of classes (the super admin's organization page). */
  organizationSummary(organizationId: string) {
    return this.prisma.forAllOrganizations(async (db) => {
      const [branches, classes] = await Promise.all([
        db.branch.findMany({
          where: { organizationId },
          orderBy: { name: 'asc' },
          select: { id: true, name: true, code: true, status: true },
        }),
        db.class.count({ where: { organizationId } }),
      ]);
      return { branches, classes };
    });
  }

  /** Number of branches per organization. */
  async branchCounts(organizationIds: string[]) {
    const rows = await this.prisma.forAllOrganizations((db) =>
      db.branch.groupBy({
        by: ['organizationId'],
        where: { organizationId: { in: organizationIds } },
        _count: { _all: true },
      }),
    );
    return Object.fromEntries(rows.map((r) => [r.organizationId, r._count._all]));
  }

  async stats() {
    return { branches: await this.prisma.forAllOrganizations((db) => db.branch.count()) };
  }

  // --- Helpers ----------------------------------------------------------------------------------

  private async createBranch(
    db: Db,
    organization: { id: string; type: OrganizationType },
    dto: CreateBranchDto,
    actor: CurrentUser,
  ) {
    const organizationId = organization.id;
    if (await db.branch.findFirst({ where: { organizationId, code: dto.code } })) {
      throw new BadRequestException(`This organization already has a branch with code ${dto.code}`);
    }
    const branch = await db.branch.create({
      data: { organizationId, name: dto.name, code: dto.code },
    });
    // Intermediate: a new branch runs every group the organization has (ADR-0032).
    await giveBranchAllGroups(db, organization, branch.id);
    await this.audit.log(db, actor, {
      action: 'create',
      entity: 'branch',
      entityId: branch.id,
      organizationId,
      branchId: branch.id,
      details: { name: branch.name, code: branch.code },
    });
    return branch;
  }

  private setBranchStatus(
    organizationId: string,
    branchId: string,
    status: 'ACTIVE' | 'INACTIVE',
    actor: CurrentUser,
  ) {
    return this.prisma.forAllOrganizations(async (db) => {
      const existing = await findBranch(db, organizationId, branchId);
      if (existing.status === status) {
        throw new BadRequestException(
          `${existing.name} is already ${status === 'ACTIVE' ? 'active' : 'inactive'}`,
        );
      }
      if (status === 'INACTIVE') {
        const { currentStudents: students } = await this.students.usage(organizationId, {
          branchId,
        });
        if (students > 0) {
          throw new BadRequestException(
            `${students} current student(s) still study at ${existing.name}; it can be deactivated once they have left or moved`,
          );
        }
      }
      const branch = await db.branch.update({ where: { id: branchId }, data: { status } });
      await this.audit.log(db, actor, {
        action: status === 'ACTIVE' ? 'activate' : 'deactivate',
        entity: 'branch',
        entityId: branchId,
        organizationId,
        branchId,
        details: { name: branch.name },
      });
      return branch;
    });
  }
}
