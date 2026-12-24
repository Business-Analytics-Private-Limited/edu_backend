/**
 * Unit tests of an organization's own screens: details, settings for every staff user, editing
 * (with the permission for the whole organization) and the dashboard by the user's places.
 */
import { ForbiddenException } from '@nestjs/common';
import type { AcademicClient } from '@app/common/clients/academic.client';
import type { IdentityClient } from '@app/common/clients/identity.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import type { AuditService } from '@app/common/audit/audit.service';
import { BRANCH, fake, fakePrisma, ORG, routes, staff } from '@app/common/testing/fakes';
import { OrganizationController } from './organization.controller';
import { OrganizationService } from './organization.service';

function setup() {
  const prisma = fakePrisma();
  const audit = fake<AuditService>();
  const identity = fake<IdentityClient>();
  const academic = fake<AcademicClient>();
  const students = fake<StudentsClient>();
  const service = new OrganizationService(prisma as never, audit, identity, academic, students);
  return { db: prisma.db, audit, identity, academic, students, service };
}

describe('OrganizationService', () => {
  it('gives the organization with its switched-on modules and year level', async () => {
    const { db, service } = setup();
    db.organization.findUniqueOrThrow.mockResolvedValue({
      id: ORG,
      type: 'INTERMEDIATE',
      modules: [{ module: { key: 'students', name: 'Students' } }],
    });
    const own = await service.getOwn(ORG);
    expect(own.modules).toEqual([{ key: 'students', name: 'Students' }]);
    expect(own.yearLevel).toEqual(expect.any(Number));
  });

  it('gives settings without contact details', async () => {
    const { db, service } = setup();
    db.organization.findUniqueOrThrow.mockResolvedValue({ id: ORG, type: 'SCHOOL' });
    await expect(service.getSettings(ORG)).resolves.toMatchObject({
      id: ORG,
      yearLevel: expect.any(Number),
    });
    expect(db.organization.findUniqueOrThrow.mock.calls[0][0].select.contactEmail).toBeUndefined();
  });

  it('edits with the permission for the whole organization, and logs it', async () => {
    const { db, audit, service } = setup();
    db.organization.update.mockResolvedValue({ id: ORG, name: 'New' });
    await service.updateOwn(ORG, { name: 'New' } as never, staff(['platform.organization.update']));
    expect(audit.log.mock.calls[0][2]).toMatchObject({
      action: 'update',
      details: { name: 'New' },
    });
    expect(() =>
      service.updateOwn(
        ORG,
        {} as never,
        staff(['platform.organization.update'], { branchId: BRANCH }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('counts the whole organization for an organization-wide role', async () => {
    const { identity, academic, students, service } = setup();
    identity.dashboard.mockResolvedValue({ users: 5, activeUsers: 4, roles: 3 });
    academic.branches.mockResolvedValue([{ status: 'ACTIVE' }, { status: 'INACTIVE' }] as never);
    students.dashboard.mockResolvedValue({ current: 10, outgoing: 1 });
    await expect(service.dashboard(ORG, staff())).resolves.toEqual({
      branches: 1,
      inactiveBranches: 1,
      users: 5,
      activeUsers: 4,
      roles: 3,
      students: { current: 10, outgoing: 1 },
    });
    expect(identity.dashboard).toHaveBeenCalledWith(ORG, null);
  });

  it("counts only a branch admin's branches, and no students without the module", async () => {
    const { identity, academic, students, service } = setup();
    identity.dashboard.mockResolvedValue({ users: 1, activeUsers: 1, roles: 1 });
    academic.branches.mockResolvedValue([]);
    const user = staff([], { branchId: BRANCH, enabledModules: ['academic'] });
    await expect(service.dashboard(ORG, user)).resolves.toMatchObject({ students: null });
    expect(identity.dashboard).toHaveBeenCalledWith(ORG, [BRANCH]);
    expect(academic.branches).toHaveBeenCalledWith(ORG, [BRANCH]);
    expect(students.dashboard).not.toHaveBeenCalled();
  });
});

describe('OrganizationController', () => {
  it('hands every route to the service', async () => {
    const service = fake<OrganizationService>();
    const user = staff();
    await routes(new OrganizationController(service), service as never, [
      ['dashboard', [ORG, user], 'dashboard', [ORG, user]],
      ['getOwn', [ORG], 'getOwn', [ORG]],
      ['getSettings', [ORG], 'getSettings', [ORG]],
      ['updateOwn', [ORG, { name: 'x' }, user], 'updateOwn', [ORG, { name: 'x' }, user]],
    ]);
  });
});
