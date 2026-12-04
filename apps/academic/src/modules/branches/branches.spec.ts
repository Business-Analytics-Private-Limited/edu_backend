/**
 * Unit tests of branches (ADR-0026, ADR-0030): who sees which branch, renaming at your branch
 * only, the super admin's add / close / reopen / delete with their refusals, and the answers
 * for other services.
 */
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { IdentityClient } from '@app/common/clients/identity.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import type { TenantClient } from '@app/common/clients/tenant.client';
import {
  BRANCH,
  fake,
  fakeDb,
  fakePrisma,
  ORG,
  OTHER_BRANCH,
  routes,
  staff,
  superAdmin,
} from '@app/common/testing/fakes';
import { BranchesController, SuperAdminBranchesController } from './branches.controller';
import { BranchesService } from './branches.service';
import { InternalBranchesController } from './internal-branches.controller';
import { assertBranchInUse, findBranch, findOrganization } from './places-in-use';

const sa = superAdmin();
const main = { id: BRANCH, organizationId: ORG, name: 'Main', code: 'MAIN', status: 'ACTIVE' };

function setup() {
  const prisma = fakePrisma();
  const audit = fake<AuditService>();
  const tenant = fake<TenantClient>();
  const identity = fake<IdentityClient>();
  const students = fake<StudentsClient>();
  students.currentPerBranch.mockResolvedValue({ [BRANCH]: 12 } as never);
  students.usage.mockResolvedValue({ students: 0, currentStudents: 0 } as never);
  identity.rolesAtBranch.mockResolvedValue(0 as never);
  const service = new BranchesService(prisma as never, audit, tenant, identity, students);
  return { prisma, db: prisma.db, audit, tenant, identity, students, service };
}

describe('places-in-use', () => {
  it('finds a branch of the organization, or says it is not found', async () => {
    const db = fakeDb();
    await expect(findBranch(db as never, ORG, BRANCH)).rejects.toThrow(NotFoundException);
    db.branch.findFirst.mockResolvedValue(main);
    expect(await findBranch(db as never, ORG, BRANCH)).toBe(main);
    expect(db.branch.findFirst.mock.calls[0][0].where).toEqual({ id: BRANCH, organizationId: ORG });
  });

  it('refuses new work at an inactive branch, and leaves "not found" to the caller', async () => {
    const db = fakeDb();
    await expect(assertBranchInUse(db as never, BRANCH)).resolves.toBeUndefined();
    db.branch.findUnique.mockResolvedValue(main);
    await expect(assertBranchInUse(db as never, BRANCH)).resolves.toBeUndefined();
    db.branch.findUnique.mockResolvedValue({ ...main, status: 'INACTIVE' });
    await expect(assertBranchInUse(db as never, BRANCH)).rejects.toThrow('Branch Main is inactive');
  });

  it('asks the Tenant service for the organization', async () => {
    const tenant = fake<TenantClient>();
    tenant.organization.mockResolvedValue({ id: ORG } as never);
    expect(await findOrganization(tenant, ORG)).toEqual({ id: ORG });
  });
});

describe('BranchesService: the organization', () => {
  it('lists every branch with its current students for someone who sees them all', async () => {
    const { db, service } = setup();
    db.branch.findMany.mockResolvedValue([main, { ...main, id: OTHER_BRANCH }]);
    const list = await service.listBranches(ORG, staff(['platform.branch.view']));
    expect(list.map((b) => b.students)).toEqual([12, 0]);
    expect(db.branch.findMany.mock.calls[0][0].where).toEqual({ organizationId: ORG });
  });

  it('lists only their own branches for a branch user', async () => {
    const { db, service } = setup();
    await service.listBranches(ORG, staff(['platform.branch.view'], { branchId: BRANCH }));
    expect(db.branch.findMany.mock.calls[0][0].where).toEqual({
      organizationId: ORG,
      id: { in: [BRANCH] },
    });
  });

  it("hides another branch as if it didn't exist", async () => {
    const { db, service } = setup();
    db.branch.findFirst.mockResolvedValue(main);
    const branchUser = staff(['platform.branch.view'], { branchId: OTHER_BRANCH });
    await expect(service.getBranch(ORG, BRANCH, branchUser)).rejects.toThrow('Branch not found');
    expect(await service.getBranch(ORG, BRANCH, staff(['platform.branch.view']))).toBe(main);
  });

  it('renames a branch at your place, with an audit entry, and refuses elsewhere', async () => {
    const { db, audit, service } = setup();
    db.branch.findFirst.mockResolvedValue(main);
    db.branch.update.mockResolvedValue({ ...main, name: 'Central' });
    const user = staff(['platform.branch.update'], { branchId: BRANCH });
    expect(await service.updateBranch(ORG, BRANCH, { name: 'Central' }, user)).toMatchObject({
      name: 'Central',
    });
    expect(audit.log.mock.calls[0][2]).toMatchObject({
      action: 'update',
      entity: 'branch',
      branchId: BRANCH,
    });
    const other = staff(['platform.branch.update'], { branchId: OTHER_BRANCH });
    await expect(service.updateBranch(ORG, BRANCH, { name: 'x' }, other)).rejects.toThrow(
      ForbiddenException,
    );
  });
});

describe('BranchesService: the super admin', () => {
  it('adds a branch, giving an Intermediate branch every group', async () => {
    const { db, audit, tenant, service } = setup();
    tenant.organization.mockResolvedValue({ id: ORG, type: 'INTERMEDIATE' } as never);
    db.branch.create.mockResolvedValue({ ...main, id: 'b-new' });
    db.class.findMany.mockResolvedValue([{ code: 'MPC' }, { code: 'MPC' }, { code: 'BIPC' }]);
    await service.addBranch(ORG, { name: 'Main', code: 'MAIN' }, sa);
    expect(db.branchGroup.createMany.mock.calls[0][0].data).toEqual([
      { organizationId: ORG, branchId: 'b-new', groupCode: 'MPC' },
      { organizationId: ORG, branchId: 'b-new', groupCode: 'BIPC' },
    ]);
    expect(audit.log.mock.calls[0][2]).toMatchObject({ action: 'create', branchId: 'b-new' });
  });

  it('adds no groups for other types or when there are none, and refuses a taken code', async () => {
    const { db, tenant, service } = setup();
    db.branch.create.mockResolvedValue(main);
    tenant.organization.mockResolvedValue({ id: ORG, type: 'SCHOOL' } as never);
    await service.addBranch(ORG, { name: 'Main', code: 'MAIN' }, sa);
    tenant.organization.mockResolvedValue({ id: ORG, type: 'INTERMEDIATE' } as never);
    await service.addBranch(ORG, { name: 'Main', code: 'MAIN' }, sa);
    expect(db.branchGroup.createMany).not.toHaveBeenCalled();
    db.branch.findFirst.mockResolvedValue(main);
    await expect(service.addBranch(ORG, { name: 'x', code: 'MAIN' }, sa)).rejects.toThrow(
      'already has a branch with code MAIN',
    );
  });

  it('closes a branch without current students and opens it again', async () => {
    const { db, audit, service } = setup();
    db.branch.findFirst.mockResolvedValue(main);
    db.branch.update.mockResolvedValue({ ...main, status: 'INACTIVE' });
    await service.deactivateBranch(ORG, BRANCH, sa);
    expect(audit.log.mock.calls[0][2].action).toBe('deactivate');
    db.branch.findFirst.mockResolvedValue({ ...main, status: 'INACTIVE' });
    await service.activateBranch(ORG, BRANCH, sa);
    expect(audit.log.mock.calls[1][2].action).toBe('activate');
  });

  it('refuses to close a branch with current students, or one already in that state', async () => {
    const { db, students, service } = setup();
    db.branch.findFirst.mockResolvedValue(main);
    students.usage.mockResolvedValue({ students: 3, currentStudents: 3 } as never);
    await expect(service.deactivateBranch(ORG, BRANCH, sa)).rejects.toThrow('3 current student(s)');
    await expect(service.activateBranch(ORG, BRANCH, sa)).rejects.toThrow('Main is already active');
    db.branch.findFirst.mockResolvedValue({ ...main, status: 'INACTIVE' });
    await expect(service.deactivateBranch(ORG, BRANCH, sa)).rejects.toThrow('already inactive');
  });

  it('deletes only an empty branch', async () => {
    const { db, audit, identity, students, service } = setup();
    db.branch.findFirst.mockResolvedValue(main);
    db.class.count.mockResolvedValue(0);
    db.holiday.count.mockResolvedValue(0);
    expect(await service.deleteBranch(ORG, BRANCH, sa)).toEqual({ deleted: true });
    expect(db.branch.delete).toHaveBeenCalledWith({ where: { id: BRANCH } });
    expect(audit.log.mock.calls[0][2]).toMatchObject({
      action: 'delete',
      details: { name: 'Main', code: 'MAIN' },
    });

    students.usage.mockResolvedValue({ students: 1, currentStudents: 0 } as never);
    await expect(service.deleteBranch(ORG, BRANCH, sa)).rejects.toThrow('Only an empty branch');

    identity.rolesAtBranch.mockResolvedValue(2 as never);
    await expect(service.deleteBranch(ORG, BRANCH, sa)).rejects.toThrow('still have roles');
    db.branch.findFirst.mockResolvedValue(null);
    await expect(service.deleteBranch(ORG, BRANCH, sa)).rejects.toThrow(NotFoundException);
  });
});

describe('BranchesService: other services', () => {
  it('lists branches, all or some, and one branch', async () => {
    const { db, service } = setup();
    await service.branches(ORG);
    await service.branches(ORG, [BRANCH]);
    expect(db.branch.findMany.mock.calls.map((c) => c[0].where)).toEqual([
      { organizationId: ORG },
      { organizationId: ORG, id: { in: [BRANCH] } },
    ]);
    db.branch.findFirst.mockResolvedValue(main);
    expect(await service.branch(ORG, BRANCH)).toBe(main);
  });

  it("sets up a new organization's structure and branches, and removes it again", async () => {
    const { db, service } = setup();
    db.branch.create.mockResolvedValue(main);
    db.class.create.mockImplementation(async ({ data }) => ({ id: data.code, ...data }));
    await service.setupOrganization(ORG, 'INTERMEDIATE', [{ name: 'Main', code: 'MAIN' }], sa);
    // Intermediate: first year, second year and long term, the first leading to the second.
    expect(db.class.create).toHaveBeenCalledTimes(3);
    expect(db.class.update).toHaveBeenCalledTimes(1);
    expect(db.branch.create).toHaveBeenCalledTimes(1);
    await service.removeOrganization(ORG);
    for (const table of ['branchGroup', 'class', 'branch']) {
      expect(db[table].deleteMany).toHaveBeenCalledWith({ where: { organizationId: ORG } });
    }
  });

  it('changes the type only while there is no structure and no students', async () => {
    const { db, students, service } = setup();
    db.class.count.mockResolvedValue(0);
    await service.changeType(ORG, 'DEGREE');
    expect(db.class.deleteMany).toHaveBeenCalledWith({
      where: { organizationId: ORG, branchId: null },
    });
    students.usage.mockResolvedValue({ students: 1, currentStudents: 1 } as never);
    await expect(service.changeType(ORG, 'SCHOOL')).rejects.toThrow(BadRequestException);
  });

  it('summarizes and counts branches', async () => {
    const { db, service } = setup();
    db.branch.findMany.mockResolvedValue([main]);
    db.class.count.mockResolvedValue(4);
    expect(await service.organizationSummary(ORG)).toEqual({ branches: [main], classes: 4 });
    db.branch.groupBy.mockResolvedValue([{ organizationId: ORG, _count: { _all: 2 } }]);
    expect(await service.branchCounts([ORG])).toEqual({ [ORG]: 2 });
    db.branch.count.mockResolvedValue(5);
    expect(await service.stats()).toEqual({ branches: 5 });
  });
});

describe('Branch controllers', () => {
  it('hand every route to the service', async () => {
    const branches = fake<BranchesService>();
    const user = staff(['platform.branch.view']);
    const dto = { name: 'Main', code: 'MAIN' };
    await routes(new BranchesController(branches), branches as never, [
      ['list', [ORG, user], 'listBranches', [ORG, user]],
      ['get', [ORG, BRANCH, user], 'getBranch', [ORG, BRANCH, user]],
      [
        'update',
        [ORG, BRANCH, { name: 'x' }, user],
        'updateBranch',
        [ORG, BRANCH, { name: 'x' }, user],
      ],
    ]);
    await routes(new SuperAdminBranchesController(branches), branches as never, [
      ['add', [ORG, dto, sa], 'addBranch', [ORG, dto, sa]],
      ['deactivate', [ORG, BRANCH, sa], 'deactivateBranch', [ORG, BRANCH, sa]],
      ['activate', [ORG, BRANCH, sa], 'activateBranch', [ORG, BRANCH, sa]],
      ['delete', [ORG, BRANCH, sa], 'deleteBranch', [ORG, BRANCH, sa]],
    ]);
    await routes(new InternalBranchesController(branches), branches as never, [
      ['branchCounts', [{ ids: [ORG] }], 'branchCounts', [[ORG]]],
      ['stats', [], 'stats', []],
      ['list', [ORG, { ids: [BRANCH] }], 'branches', [ORG, [BRANCH]]],
      ['one', [ORG, BRANCH], 'branch', [ORG, BRANCH]],
      [
        'setup',
        [ORG, { type: 'SCHOOL', branches: [dto] }, sa],
        'setupOrganization',
        [ORG, 'SCHOOL', [dto], sa],
      ],
      ['remove', [ORG], 'removeOrganization', [ORG]],
      ['changeType', [ORG, { type: 'DEGREE' }], 'changeType', [ORG, 'DEGREE']],
      ['summary', [ORG], 'organizationSummary', [ORG]],
    ]);
  });
});
