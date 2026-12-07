/**
 * Unit tests of the Tenant service's organizations: the super admin's dashboard, list, create
 * (with its admin and branches, undone when a step fails), edit, suspend, modules; and the
 * internal answers other services use.
 */
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { AcademicClient } from '@app/common/clients/academic.client';
import type { IdentityClient } from '@app/common/clients/identity.client';
import type { AuditService } from '@app/common/audit/audit.service';
import { fake, fakePrisma, ORG, routes, superAdmin } from '@app/common/testing/fakes';
import { CreateOrganizationDto, ListOrganizationsQuery } from './dto/organization.dto';
import { InternalOrganizationsController } from './internal-organizations.controller';
import { OrganizationsInternalService } from './organizations-internal.service';
import { OrganizationsService } from './organizations.service';
import { SuperAdminController } from './super-admin.controller';

const actor = superAdmin();
const MODULES = [
  { key: 'academic', name: 'Academic', dependsOn: [] },
  { key: 'students', name: 'Students', dependsOn: ['academic'] },
];

function setup() {
  const prisma = fakePrisma();
  const audit = fake<AuditService>();
  const identity = fake<IdentityClient>();
  const academic = fake<AcademicClient>();
  const service = new OrganizationsService(prisma as never, audit, identity, academic);
  return { prisma, db: prisma.db, audit, identity, academic, service };
}

const createDto = (): CreateOrganizationDto =>
  Object.assign(new CreateOrganizationDto(), {
    name: 'Sri Vidya',
    slug: 'sri-vidya',
    code: 'SV',
    type: 'INTERMEDIATE',
    branches: [{ name: 'Main', code: 'MN' }],
    admin: { name: 'Admin', email: 'Admin@SV.in', password: 'Secret@123' },
  });

describe('OrganizationsService', () => {
  it('gives the dashboard with counts from every service', async () => {
    const { db, identity, academic, service } = setup();
    db.organization.count
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(1);
    db.organization.findMany.mockResolvedValue([{ id: ORG }]);
    identity.staffTotal.mockResolvedValue(40);
    academic.branchTotal.mockResolvedValue(6);
    await expect(service.dashboard()).resolves.toEqual({
      organizations: { total: 3, active: 2, suspended: 1 },
      users: 40,
      branches: 6,
      recentOrganizations: [{ id: ORG }],
    });
  });

  it('lists modules', async () => {
    const { db, service } = setup();
    db.module.findMany.mockResolvedValue(MODULES);
    await expect(service.modules()).resolves.toEqual(MODULES);
  });

  it('lists organizations with their user and branch counts, searching name and slug', async () => {
    const { db, identity, academic, service } = setup();
    db.organization.findMany.mockResolvedValue([{ id: ORG }, { id: 'o2' }]);
    db.organization.count.mockResolvedValue(2);
    identity.userCounts.mockResolvedValue({ [ORG]: 5 });
    academic.branchCounts.mockResolvedValue({ o2: 1 });
    const query = Object.assign(new ListOrganizationsQuery(), { search: 'sri', status: 'ACTIVE' });
    const page = await service.list(query);
    expect(page.items.map((o) => o._count)).toEqual([
      { users: 5, branches: 0 },
      { users: 0, branches: 1 },
    ]);
    expect(db.organization.findMany.mock.calls[0][0].where.OR).toHaveLength(2);
  });

  it('lists nothing without asking other services', async () => {
    const { db, identity, service } = setup();
    db.organization.count.mockResolvedValue(0);
    await expect(service.list(new ListOrganizationsQuery())).resolves.toMatchObject({ items: [] });
    expect(identity.userCounts).not.toHaveBeenCalled();
  });

  it('creates an organization with its levels, admin and branches', async () => {
    const { db, audit, identity, academic, service } = setup();
    identity.emailInUse.mockResolvedValue(false);
    db.organization.create.mockImplementation(async ({ data }) => ({ id: ORG, ...data }));
    identity.setupOrganization.mockResolvedValue({
      admin: { id: 'u1', name: 'Admin', email: 'admin@sv.in' },
    });
    const created = await service.create(createDto(), actor);
    expect(created).toMatchObject({ id: ORG, levelNames: expect.any(Array), admin: { id: 'u1' } });
    expect(academic.setupOrganization).toHaveBeenCalledWith(
      ORG,
      { type: 'INTERMEDIATE', branches: [{ name: 'Main', code: 'MN' }] },
      actor,
    );
    expect(audit.log.mock.calls[0][2]).toMatchObject({
      action: 'create',
      details: { adminEmail: 'admin@sv.in' },
    });
  });

  it('refuses a branch code twice and an email already used', async () => {
    const { identity, service } = setup();
    const twice = createDto();
    twice.branches.push({ name: 'Other', code: 'MN' });
    await expect(service.create(twice, actor)).rejects.toThrow('Branch code MN is used twice');
    identity.emailInUse.mockResolvedValue(true);
    await expect(service.create(createDto(), actor)).rejects.toThrow(ConflictException);
  });

  it('undoes everything when a later step fails', async () => {
    const { db, audit, identity, academic, service } = setup();
    identity.emailInUse.mockResolvedValue(false);
    db.organization.create.mockResolvedValue({ id: ORG, name: 'x', slug: 'x', type: 'SCHOOL' });
    identity.setupOrganization.mockResolvedValue({ admin: {} as never });
    academic.setupOrganization.mockRejectedValue(new Error('academic down'));
    identity.removeOrganization.mockResolvedValue(undefined);
    academic.removeOrganization.mockRejectedValue(new Error('still down'));
    await expect(service.create(createDto(), actor)).rejects.toThrow('academic down');
    expect(db.organization.deleteMany).toHaveBeenCalledWith({ where: { id: ORG } });
    expect(audit.log.mock.calls.at(-1)?.[2].action).toBe('undo create');
  });

  it('gives one organization with its people, branches and modules', async () => {
    const { db, identity, academic, service } = setup();
    db.organization.findUnique.mockResolvedValue({
      id: ORG,
      modules: [
        { moduleKey: 'academic', enabled: true },
        { moduleKey: 'students', enabled: false },
      ],
    });
    db.module.findMany.mockResolvedValue(MODULES);
    identity.organizationSummary.mockResolvedValue({ users: 4, roles: 9, admins: [] });
    academic.organizationSummary.mockResolvedValue({
      branches: [{ id: 'b' } as never],
      classes: 12,
    });
    const organization = await service.get(ORG);
    expect(organization._count).toEqual({ users: 4, branches: 1, roles: 9, classes: 12 });
    expect(organization.modules.map((m) => m.enabled)).toEqual([true, false]);
    db.organization.findUnique.mockResolvedValue(null);
    await expect(service.get(ORG)).rejects.toThrow(NotFoundException);
  });

  it('edits an organization, changing its structure when the type changes', async () => {
    const { db, academic, service } = setup();
    db.organization.findUnique.mockResolvedValue({ id: ORG, type: 'SCHOOL' });
    db.organization.update.mockResolvedValue({ id: ORG });
    await service.update(ORG, { type: 'DEGREE' } as never, actor);
    expect(academic.changeType).toHaveBeenCalledWith(ORG, 'DEGREE', actor);
    expect(db.organization.update.mock.calls[0][0].data.levelNames).toBeDefined();
    await service.update(ORG, { name: 'New' } as never, actor);
    expect(academic.changeType).toHaveBeenCalledTimes(1);
    db.organization.findUnique.mockResolvedValue(null);
    await expect(service.update(ORG, {} as never, actor)).rejects.toThrow(NotFoundException);
  });

  it('suspends and activates', async () => {
    const { audit, service } = setup();
    await service.setStatus(ORG, 'SUSPENDED', actor);
    await service.setStatus(ORG, 'ACTIVE', actor);
    expect(audit.log.mock.calls.map((c) => c[2].action)).toEqual(['suspend', 'activate']);
  });

  it('switches a module on when what it needs is on', async () => {
    const { db, audit, service } = setup();
    db.organization.findUnique.mockResolvedValue({ id: ORG, modules: [{ moduleKey: 'academic' }] });
    db.module.findMany.mockResolvedValue(MODULES);
    await expect(service.setModule(ORG, 'students', true, actor)).resolves.toEqual({
      moduleKey: 'students',
      enabled: true,
    });
    expect(db.organizationModule.upsert).toHaveBeenCalled();
    expect(audit.log.mock.calls[0][2].action).toBe('module_on');
    await service.setModule(ORG, 'students', false, actor);
    expect(audit.log.mock.calls[1][2].action).toBe('module_off');
  });

  it('refuses unknown organizations and modules, and missing requirements', async () => {
    const { db, service } = setup();
    db.organization.findUnique.mockResolvedValue(null);
    await expect(service.setModule(ORG, 'students', true, actor)).rejects.toThrow(
      NotFoundException,
    );
    db.organization.findUnique.mockResolvedValue({ id: ORG, modules: [] });
    db.module.findMany.mockResolvedValue(MODULES);
    await expect(service.setModule(ORG, 'nope', true, actor)).rejects.toThrow('No module "nope"');
    await expect(service.setModule(ORG, 'students', true, actor)).rejects.toThrow(
      BadRequestException,
    );
  });
});

describe('OrganizationsInternalService', () => {
  function internal() {
    const prisma = fakePrisma();
    return { db: prisma.db, service: new OrganizationsInternalService(prisma as never) };
  }

  it('lists ids by status and module', async () => {
    const { db, service } = internal();
    db.organization.findMany.mockResolvedValue([{ id: ORG }]);
    await expect(service.ids({ status: 'ACTIVE', module: 'attendance' })).resolves.toEqual([ORG]);
    expect(db.organization.findMany.mock.calls[0][0].where).toEqual({
      status: 'ACTIVE',
      modules: { some: { moduleKey: 'attendance', enabled: true } },
    });
    await service.ids({});
    expect(db.organization.findMany.mock.calls[1][0].where).toEqual({});
  });

  it('gives names, one organization with its modules, and changes settings', async () => {
    const { db, service } = internal();
    db.organization.findMany.mockResolvedValue([{ id: ORG, name: 'A' }]);
    await expect(service.names([ORG])).resolves.toEqual([{ id: ORG, name: 'A' }]);
    db.organization.findUnique.mockResolvedValue({ id: ORG, modules: [{ moduleKey: 'students' }] });
    await expect(service.get(ORG)).resolves.toEqual({ id: ORG, enabledModules: ['students'] });
    await expect(service.updateSettings(ORG, { timeZone: 'Asia/Kolkata' })).resolves.toMatchObject({
      id: ORG,
    });
    expect(db.organization.update).toHaveBeenCalledWith({
      where: { id: ORG },
      data: { timeZone: 'Asia/Kolkata' },
    });
    db.organization.findUnique.mockResolvedValue(null);
    await expect(service.get(ORG)).rejects.toThrow(NotFoundException);
    await expect(service.updateSettings(ORG, {})).rejects.toThrow(NotFoundException);
  });
});

describe('controllers', () => {
  it('SuperAdminController hands every route to the service', async () => {
    const service = fake<OrganizationsService>();
    const query = new ListOrganizationsQuery();
    await routes(new SuperAdminController(service), service as never, [
      ['dashboard', [], 'dashboard', []],
      ['modules', [], 'modules', []],
      ['list', [query], 'list', [query]],
      ['create', [createDto(), actor], 'create', [createDto(), actor]],
      ['get', [ORG], 'get', [ORG]],
      ['update', [ORG, { name: 'x' }, actor], 'update', [ORG, { name: 'x' }, actor]],
      ['suspend', [ORG, actor], 'setStatus', [ORG, 'SUSPENDED', actor]],
      ['activate', [ORG, actor], 'setStatus', [ORG, 'ACTIVE', actor]],
      [
        'setModule',
        [ORG, 'students', { enabled: true }, actor],
        'setModule',
        [ORG, 'students', true, actor],
      ],
    ]);
  });

  it('InternalOrganizationsController hands every route to the service', async () => {
    const service = fake<OrganizationsInternalService>();
    await routes(new InternalOrganizationsController(service), service as never, [
      ['ids', [{}], 'ids', [{}]],
      ['names', [{ ids: [ORG] }], 'names', [[ORG]]],
      ['get', [ORG], 'get', [ORG]],
      ['updateSettings', [ORG, { timeZone: 'UTC' }], 'updateSettings', [ORG, { timeZone: 'UTC' }]],
    ]);
  });
});
