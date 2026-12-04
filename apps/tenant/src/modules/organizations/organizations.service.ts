/**
 * What the super admin can do with organizations: list, create (with its type, first admin and
 * branches), view, edit, suspend / activate, and switch modules on and off.
 *
 * Since the split into services (ADR-0040) an organization's parts live in three services:
 *   Tenant (here)   the organization, its settings and modules
 *   Identity        its roles, users and first admin
 *   Academic        its branches and built-in structure
 * Creating one is therefore three steps; if a later step fails, the earlier ones are undone.
 * (Branches are added, closed and deleted in the Academic service; resetting an admin's password
 * in the Identity service.)
 *
 * Super admins work across all organizations, so every query runs in forAllOrganizations.
 * Every change is written to the audit log in the same transaction.
 */
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrganizationStatus, Prisma } from '@eduplatform/prisma-tenant';
import { AuditService } from '@app/common/audit/audit.service';
import { AcademicClient } from '@app/common/clients/academic.client';
import { IdentityClient } from '@app/common/clients/identity.client';
import type { CurrentUser } from '@app/common/current-user';
import { PRESETS } from '@app/common/organization-types';
import { paginated, toSkipTake } from '@app/common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateOrganizationDto,
  ListOrganizationsQuery,
  UpdateOrganizationDto,
} from './dto/organization.dto';
import { checkModuleChange } from './module-rules';

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly identity: IdentityClient,
    private readonly academic: AcademicClient,
  ) {}

  /** Numbers for the super admin dashboard. */
  async dashboard() {
    const [counts, users, branches] = await Promise.all([
      this.prisma.forAllOrganizations((db) =>
        Promise.all([
          db.organization.count(),
          db.organization.count({ where: { status: 'ACTIVE' } }),
          db.organization.count({ where: { status: 'SUSPENDED' } }),
          db.organization.findMany({ orderBy: { createdAt: 'desc' }, take: 5 }),
        ]),
      ),
      this.identity.staffTotal(),
      this.academic.branchTotal(),
    ]);
    const [total, active, suspended, recent] = counts;
    return {
      organizations: { total, active, suspended },
      users,
      branches,
      recentOrganizations: recent,
    };
  }

  /** The modules that can be switched on for organizations. */
  modules() {
    return this.prisma.module.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  async list(query: ListOrganizationsQuery) {
    const where: Prisma.OrganizationWhereInput = {
      status: query.status,
      ...(query.search && {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { slug: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
    };
    const [items, total] = await this.prisma.forAllOrganizations((db) =>
      Promise.all([
        db.organization.findMany({ where, orderBy: { createdAt: 'desc' }, ...toSkipTake(query) }),
        db.organization.count({ where }),
      ]),
    );
    // How many users and branches each has: from the services that keep them.
    const ids = items.map((o) => o.id);
    const [users, branches] = ids.length
      ? await Promise.all([this.identity.userCounts(ids), this.academic.branchCounts(ids)])
      : [{}, {}];
    return paginated(
      items.map((o) => ({
        ...o,
        _count: { users: users[o.id] ?? 0, branches: branches[o.id] ?? 0 },
      })),
      total,
      query,
    );
  }

  /**
   * Creates an organization together with:
   *   - every predefined role, and its first admin user (Identity service),
   *   - its branches, and what its type always has, e.g. Intermediate: Junior, Senior,
   *     Long Term (Academic service).
   */
  async create(dto: CreateOrganizationDto, actor: CurrentUser) {
    const codes = dto.branches.map((b) => b.code);
    const repeated = codes.find((code, index) => codes.indexOf(code) !== index);
    if (repeated) throw new BadRequestException(`Branch code ${repeated} is used twice`);
    // Checked first, so the usual mistake doesn't leave half an organization to undo.
    if (await this.identity.emailInUse(dto.admin.email)) {
      throw new ConflictException('This email is already used by another user');
    }

    const organization = await this.prisma.forAllOrganizations(async (db) => {
      const created = await db.organization.create({
        data: {
          name: dto.name,
          slug: dto.slug,
          code: dto.code,
          type: dto.type,
          levelNames: PRESETS[dto.type].levels,
          contactName: dto.contactName,
          contactEmail: dto.contactEmail,
          contactPhone: dto.contactPhone,
        },
      });
      await this.audit.log(db, actor, {
        action: 'create',
        entity: 'organization',
        entityId: created.id,
        organizationId: created.id,
        details: {
          name: created.name,
          slug: created.slug,
          type: created.type,
          adminEmail: dto.admin.email.toLowerCase(),
        },
      });
      return created;
    });

    try {
      const { admin } = await this.identity.setupOrganization(organization.id, dto.admin, actor);
      await this.academic.setupOrganization(
        organization.id,
        { type: dto.type, branches: dto.branches },
        actor,
      );
      return { ...organization, admin };
    } catch (error) {
      await this.undoCreate(organization.id, actor);
      throw error;
    }
  }

  /** One organization with its modules (on / off), branches, counts and admins. */
  async get(id: string) {
    const organization = await this.prisma.forAllOrganizations((db) =>
      db.organization.findUnique({ where: { id }, include: { modules: true } }),
    );
    if (!organization) throw new NotFoundException('Organization not found');
    const [allModules, people, academic] = await Promise.all([
      this.prisma.module.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.identity.organizationSummary(id),
      this.academic.organizationSummary(id),
    ]);
    const { modules: switchedModules, ...rest } = organization;
    return {
      ...rest,
      _count: {
        users: people.users,
        branches: academic.branches.length,
        roles: people.roles,
        classes: academic.classes,
      },
      admins: people.admins,
      branches: academic.branches,
      modules: allModules.map((module) => ({
        ...module,
        enabled: switchedModules.some((m) => m.moduleKey === module.key && m.enabled),
      })),
    };
  }

  async update(id: string, dto: UpdateOrganizationDto, actor: CurrentUser) {
    const existing = await this.prisma.forAllOrganizations((db) =>
      db.organization.findUnique({ where: { id } }),
    );
    if (!existing) throw new NotFoundException('Organization not found');
    const typeChanges = dto.type !== undefined && dto.type !== existing.type;
    // The structure follows the type: the Academic service refuses once there is anything to
    // fit, else replaces the built-in structure.
    if (typeChanges) await this.academic.changeType(id, dto.type!, actor);
    return this.prisma.forAllOrganizations(async (db) => {
      const organization = await db.organization.update({
        where: { id },
        data: { ...dto, ...(typeChanges && { levelNames: PRESETS[dto.type!].levels }) },
      });
      await this.audit.log(db, actor, {
        action: 'update',
        entity: 'organization',
        entityId: id,
        organizationId: id,
        details: { ...dto },
      });
      return organization;
    });
  }

  /** Suspended organizations can't log in; their data is kept. */
  setStatus(id: string, status: OrganizationStatus, actor: CurrentUser) {
    return this.prisma.forAllOrganizations(async (db) => {
      const organization = await db.organization.update({ where: { id }, data: { status } });
      await this.audit.log(db, actor, {
        action: status === 'SUSPENDED' ? 'suspend' : 'activate',
        entity: 'organization',
        entityId: id,
        organizationId: id,
      });
      return organization;
    });
  }

  /** Switches a module on or off for an organization, following the dependency rules. */
  setModule(id: string, moduleKey: string, enabled: boolean, actor: CurrentUser) {
    return this.prisma.forAllOrganizations(async (db) => {
      const organization = await db.organization.findUnique({
        where: { id },
        include: { modules: { where: { enabled: true } } },
      });
      if (!organization) throw new NotFoundException('Organization not found');

      const allModules = await db.module.findMany();
      const module = allModules.find((m) => m.key === moduleKey);
      if (!module) throw new NotFoundException(`No module "${moduleKey}"`);

      const enabledKeys = organization.modules.map((m) => m.moduleKey);
      const problem = checkModuleChange(module, enabled, allModules, enabledKeys);
      if (problem) throw new BadRequestException(problem);

      await db.organizationModule.upsert({
        where: { organizationId_moduleKey: { organizationId: id, moduleKey } },
        update: { enabled },
        create: { organizationId: id, moduleKey, enabled },
      });
      await this.audit.log(db, actor, {
        action: enabled ? 'module_on' : 'module_off',
        entity: 'organization',
        entityId: id,
        organizationId: id,
        details: { module: moduleKey },
      });
      return { moduleKey, enabled };
    });
  }

  /** Removes a half-created organization from every service (best effort, then logged). */
  private async undoCreate(id: string, actor: CurrentUser) {
    await Promise.allSettled([
      this.identity.removeOrganization(id),
      this.academic.removeOrganization(id),
    ]);
    await this.prisma.forAllOrganizations(async (db) => {
      await db.organizationModule.deleteMany({ where: { organizationId: id } });
      await db.organization.deleteMany({ where: { id } });
      await this.audit.log(db, actor, {
        action: 'undo create',
        entity: 'organization',
        entityId: id,
        organizationId: id,
      });
    });
  }
}
