/**
 * Unit tests of the Identity service's answers for other services (ADR-0040): a new
 * organization's first admin, dashboard numbers, staff lookups, portal logins and the
 * "portal.logins.remove" event.
 */
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { EventHandlers } from '@app/common/events/event-handlers';
import { BRANCH, fake, fakePrisma, ORG, routes, superAdmin } from '@app/common/testing/fakes';
import type { PredefinedRolesService } from '../roles/predefined-roles.service';
import { InternalController } from './internal.controller';
import { InternalService } from './internal.service';
import { PortalLoginsHandler } from './portal-logins.handler';
import { StaffLookupService } from './staff-lookup.service';

jest.mock('bcryptjs', () => ({
  hash: jest.fn(async (p: string) => `hash:${p}`),
  compare: jest.fn(),
}));

const sa = superAdmin();

function setup() {
  const prisma = fakePrisma();
  const audit = fake<AuditService>();
  const roles = fake<PredefinedRolesService>();
  const lookups = new StaffLookupService();
  const service = new InternalService(prisma as never, audit, roles, lookups);
  return { prisma, db: prisma.db, audit, roles, service };
}

describe('InternalService: organizations', () => {
  it('copies the roles and makes the first admin with the Organization admin role', async () => {
    const { db, audit, roles, service } = setup();
    roles.copyToOrganization.mockResolvedValue({ org_admin: 'r-admin' });
    db.user.create.mockResolvedValue({ id: 'u1', name: 'Asha', email: 'asha@x.in' });
    const out = await service.setupOrganization(
      ORG,
      { name: 'Asha', email: 'Asha@X.in', password: 'secret123' },
      sa,
    );
    expect(out).toEqual({ admin: { id: 'u1', name: 'Asha', email: 'asha@x.in' } });
    const data = db.user.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      organizationId: ORG,
      email: 'asha@x.in',
      passwordHash: 'hash:secret123',
    });
    expect(data.roles.create).toEqual({ roleId: 'r-admin', organizationId: ORG });
    expect(audit.log.mock.calls[0][2]).toMatchObject({
      action: 'create',
      entity: 'user',
      organizationId: ORG,
    });
  });

  it('removes everything of an organization that could not be created', async () => {
    const { db, service } = setup();
    db.user.findMany.mockResolvedValue([{ id: 'u1' }, { id: 'u2' }]);
    await service.removeOrganization(ORG);
    expect(db.loginSession.deleteMany).toHaveBeenCalledWith({
      where: { userId: { in: ['u1', 'u2'] } },
    });
    for (const table of ['userRole', 'user', 'role']) {
      expect(db[table].deleteMany).toHaveBeenCalledWith({ where: { organizationId: ORG } });
    }
  });

  it('says whether an email is taken, case ignored', async () => {
    const { db, service } = setup();
    db.user.findUnique.mockResolvedValueOnce({ id: 'u1' }).mockResolvedValueOnce(null);
    expect(await service.emailInUse('A@X.IN')).toEqual({ inUse: true });
    expect(await service.emailInUse('b@x.in')).toEqual({ inUse: false });
    expect(db.user.findUnique.mock.calls[0][0].where).toEqual({ email: 'a@x.in' });
  });

  it("summarizes an organization's users, roles and admins", async () => {
    const { db, service } = setup();
    db.user.count.mockResolvedValue(4);
    db.role.count.mockResolvedValue(7);
    db.user.findMany.mockResolvedValue([{ id: 'u1' }]);
    expect(await service.organizationSummary(ORG)).toEqual({
      users: 4,
      roles: 7,
      admins: [{ id: 'u1' }],
    });
  });

  it('counts users per organization and staff of every organization', async () => {
    const { db, service } = setup();
    db.user.groupBy.mockResolvedValue([{ organizationId: ORG, _count: { _all: 3 } }]);
    expect(await service.userCounts([ORG])).toEqual({ [ORG]: 3 });
    db.user.count.mockResolvedValue(12);
    expect(await service.stats()).toEqual({ staff: 12 });
  });

  it('gives dashboard numbers for the whole organization or some branches', async () => {
    const { db, service } = setup();
    db.user.count.mockResolvedValueOnce(5).mockResolvedValueOnce(4);
    db.role.count.mockResolvedValue(9);
    expect(await service.dashboard(ORG, null)).toEqual({ users: 5, activeUsers: 4, roles: 9 });
    expect(db.user.count.mock.calls[0][0].where).toEqual({ organizationId: ORG, kind: 'STAFF' });
    await service.dashboard(ORG, [BRANCH]);
    expect(db.user.count.mock.calls[2][0].where.roles).toEqual({
      some: { branchId: { in: [BRANCH] } },
    });
    expect(db.user.count.mock.calls[3][0].where.status).toBe('ACTIVE');
  });

  it('counts the roles given at a branch', async () => {
    const { db, service } = setup();
    db.userRole.count.mockResolvedValue(2);
    expect(await service.rolesAtBranch(ORG, BRANCH)).toEqual({ count: 2 });
    expect(db.userRole.count.mock.calls[0][0].where).toEqual({
      organizationId: ORG,
      branchId: BRANCH,
    });
  });
});

describe('InternalService and StaffLookupService: staff', () => {
  it('lists active staff with a role at the branch, role names once each', async () => {
    const { db, prisma, service } = setup();
    db.user.findMany.mockResolvedValue([
      {
        id: 'u1',
        name: 'Asha',
        email: 'a@x.in',
        roles: [{ role: { name: 'Faculty' } }, { role: { name: 'Faculty' } }],
      },
    ]);
    expect(await service.staffAtBranch(ORG, BRANCH)).toEqual([
      { id: 'u1', name: 'Asha', email: 'a@x.in', roleNames: ['Faculty'] },
    ]);
    expect(prisma.forOrganization).toHaveBeenCalledWith(ORG, expect.any(Function));
    expect(db.user.findMany.mock.calls[0][0].where).toMatchObject({
      organizationId: ORG,
      kind: 'STAFF',
      status: 'ACTIVE',
    });
  });

  it("gives a staff member's branches once each, and finds one staff member", async () => {
    const { db, service } = setup();
    db.userRole.findMany.mockResolvedValue([{ branchId: BRANCH }, { branchId: BRANCH }]);
    expect(await service.staffBranches(ORG, 'u1')).toEqual([BRANCH]);
    db.user.findFirst.mockResolvedValue(null);
    expect(await service.findStaff(ORG, 'u9')).toEqual({ staff: null });
    expect(db.user.findFirst.mock.calls[0][0].where).toEqual({
      id: 'u9',
      organizationId: ORG,
      kind: 'STAFF',
    });
  });

  it('gives user names within the organization only', async () => {
    const { db, service } = setup();
    db.user.findMany.mockResolvedValue([{ id: 'u1', name: 'Asha' }]);
    expect(await service.userNames(ORG, ['u1'])).toEqual([{ id: 'u1', name: 'Asha' }]);
    expect(db.user.findMany.mock.calls[0][0].where).toEqual({
      organizationId: ORG,
      id: { in: ['u1'] },
    });
  });
});

describe('InternalService: portal logins', () => {
  const studentLogin = {
    kind: 'STUDENT' as const,
    studentId: 's1',
    name: 'Kiran',
    email: 'K@x.in',
    password: 'secret123',
  };
  const parentLogin = {
    kind: 'PARENT' as const,
    guardianId: 'g1',
    name: 'Latha',
    email: 'l@x.in',
    password: 'secret123',
  };

  it('needs the student or the guardian', () => {
    const { service } = setup();
    expect(() => service.createPortalLogin(ORG, { ...studentLogin, studentId: undefined })).toThrow(
      BadRequestException,
    );
    expect(() => service.createPortalLogin(ORG, { ...parentLogin, guardianId: undefined })).toThrow(
      'Choose the guardian',
    );
  });

  it("makes a student's login, and refuses a second one", async () => {
    const { db, service } = setup();
    db.user.create.mockResolvedValue({ id: 'u5' });
    await service.createPortalLogin(ORG, studentLogin);
    expect(db.user.create.mock.calls[0][0].data).toMatchObject({
      organizationId: ORG,
      kind: 'STUDENT',
      studentId: 's1',
      email: 'k@x.in',
      passwordHash: 'hash:secret123',
    });
    db.user.findFirst.mockResolvedValue({ id: 'u5' });
    await expect(service.createPortalLogin(ORG, studentLogin)).rejects.toThrow(
      'This student already has a login',
    );
  });

  it("makes a parent's login, and says a second one covers all their children", async () => {
    const { db, service } = setup();
    await service.createPortalLogin(ORG, parentLogin);
    expect(db.user.findFirst.mock.calls[0][0].where).toEqual({ guardianId: 'g1' });
    expect(db.user.create.mock.calls[0][0].data).toMatchObject({
      kind: 'PARENT',
      guardianId: 'g1',
    });
    db.user.findFirst.mockResolvedValue({ id: 'u6' });
    await expect(service.createPortalLogin(ORG, parentLogin)).rejects.toThrow(ConflictException);
  });

  it('lists the logins of students and guardians', async () => {
    const { db, service } = setup();
    await service.portalLogins(ORG, ['s1'], ['g1']);
    expect(db.user.findMany.mock.calls[0][0].where).toEqual({
      organizationId: ORG,
      OR: [{ studentId: { in: ['s1'] } }, { guardianId: { in: ['g1'] } }],
    });
  });

  it('deletes a portal login with its sessions, never a staff login', async () => {
    const { db, service } = setup();
    await expect(service.deletePortalLogin(ORG, 'u1')).rejects.toThrow(NotFoundException);
    expect(db.user.findFirst.mock.calls[0][0].where.kind).toEqual({ not: 'STAFF' });
    db.user.findFirst.mockResolvedValue({ id: 'u5' });
    await service.deletePortalLogin(ORG, 'u5');
    expect(db.loginSession.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u5' } });
    expect(db.user.delete).toHaveBeenCalledWith({ where: { id: 'u5' } });
  });

  it('deactivates active logins of outgoing students and guardians', async () => {
    const { db, service } = setup();
    db.user.updateMany.mockResolvedValue({ count: 2 });
    expect(await service.deactivatePortalLogins(ORG, ['s1'], [])).toEqual({ count: 2 });
    expect(db.user.updateMany.mock.calls[0][0]).toMatchObject({
      where: { organizationId: ORG, status: 'ACTIVE' },
      data: { status: 'INACTIVE' },
    });
  });
});

describe('PortalLoginsHandler', () => {
  it('listens to "portal.logins.remove" and deletes those logins and their sessions', async () => {
    const prisma = fakePrisma();
    const events = fake<EventHandlers>();
    const handler = new PortalLoginsHandler(events, prisma as never);
    handler.onModuleInit();
    expect(events.on.mock.calls[0][0]).toBe('portal.logins.remove');
    prisma.db.user.findMany.mockResolvedValue([{ id: 'u5' }]);
    await (events.on.mock.calls[0][1] as (p: unknown) => Promise<void>)({
      organizationId: ORG,
      studentIds: ['s1'],
      guardianIds: [],
    });
    expect(prisma.forOrganization).toHaveBeenCalledWith(ORG, expect.any(Function));
    expect(prisma.db.user.findMany.mock.calls[0][0].where.kind).toEqual({ not: 'STAFF' });
    expect(prisma.db.loginSession.deleteMany).toHaveBeenCalledWith({
      where: { userId: { in: ['u5'] } },
    });
    expect(prisma.db.user.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['u5'] } } });
  });
});

describe('InternalController', () => {
  it('hands every route to the service', async () => {
    const internal = fake<InternalService>();
    const admin = { name: 'Asha', email: 'a@x.in', password: 'secret123' };
    const login = { kind: 'STUDENT', studentId: 's1' } as never;
    await routes(new InternalController(internal), internal as never, [
      ['userCounts', [{ ids: [ORG] }], 'userCounts', [[ORG]]],
      ['setup', [ORG, { admin }, sa], 'setupOrganization', [ORG, admin, sa]],
      ['remove', [ORG], 'removeOrganization', [ORG]],
      ['summary', [ORG], 'organizationSummary', [ORG]],
      ['rolesAtBranch', [ORG, BRANCH], 'rolesAtBranch', [ORG, BRANCH]],
      ['staffAtBranch', [ORG, { branchId: BRANCH }], 'staffAtBranch', [ORG, BRANCH]],
      ['staffBranches', [ORG, 'u1'], 'staffBranches', [ORG, 'u1']],
      ['findStaff', [ORG, 'u1'], 'findStaff', [ORG, 'u1']],
      ['userNames', [ORG, { ids: ['u1'] }], 'userNames', [ORG, ['u1']]],
      ['emailInUse', [{ email: 'a@x.in' }], 'emailInUse', ['a@x.in']],
      ['stats', [], 'stats', []],
      ['createPortalLogin', [ORG, login], 'createPortalLogin', [ORG, login]],
      ['deletePortalLogin', [ORG, 'u5'], 'deletePortalLogin', [ORG, 'u5']],
    ]);
  });

  it('passes empty lists and the whole-organization choice on', async () => {
    const internal = fake<InternalService>();
    const controller = new InternalController(internal);
    await controller.dashboard(ORG, { wholeOrganization: true } as never);
    await controller.dashboard(ORG, { branchIds: [BRANCH] } as never);
    await controller.dashboard(ORG, {} as never);
    expect(internal.dashboard.mock.calls).toEqual([
      [ORG, null],
      [ORG, [BRANCH]],
      [ORG, []],
    ]);
    await controller.portalLogins(ORG, {});
    await controller.deactivate(ORG, { studentIds: ['s1'] });
    expect(internal.portalLogins).toHaveBeenCalledWith(ORG, [], []);
    expect(internal.deactivatePortalLogins).toHaveBeenCalledWith(ORG, ['s1'], []);
  });
});
