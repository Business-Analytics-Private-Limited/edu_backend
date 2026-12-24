/**
 * Unit tests of staff users (ADR-0017, ADR-0030, ADR-0036): who sees whom, giving and taking
 * roles only within your reach and permissions, the last Organization admin, deactivation and
 * temporary passwords.
 */
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import type { AcademicClient } from '@app/common/clients/academic.client';
import type { AuditService } from '@app/common/audit/audit.service';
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
import { OrganizationAdminsController } from './organization-admins.controller';
import { generateTemporaryPassword, issueTemporaryPassword } from './temporary-password';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

jest.mock('bcryptjs', () => ({
  hash: jest.fn(async (p: string) => `hash:${p}`),
  compare: jest.fn(),
}));

const ALL = [
  'access.user.view',
  'access.user.create',
  'access.user.update',
  'students.student.view',
];
const admin = staff(ALL, { admin: true });
const branchAdmin = staff(ALL, { branchId: BRANCH });

const row = (
  roles: {
    id?: string;
    branchId: string | null;
    permissions?: string[];
    templateKey?: string | null;
    name?: string;
  }[],
  extra = {},
) => ({
  id: 'u2',
  name: 'Ravi',
  email: 'ravi@x.in',
  status: 'ACTIVE',
  lastLoginAt: null,
  createdAt: new Date(),
  roles: roles.map((r, i) => ({
    id: r.id ?? `ur${i}`,
    branchId: r.branchId,
    role: {
      id: `r${i}`,
      name: r.name ?? 'Faculty',
      permissions: r.permissions ?? ['students.student.view'],
      templateKey: r.templateKey ?? null,
    },
  })),
  ...extra,
});

function setup() {
  const prisma = fakePrisma();
  const audit = fake<AuditService>();
  const academic = fake<AcademicClient>();
  academic.branches.mockResolvedValue([{ id: BRANCH, name: 'Main' }] as never);
  academic.branch.mockResolvedValue({ id: BRANCH, name: 'Main', status: 'ACTIVE' } as never);
  const service = new UsersService(prisma as never, audit, academic);
  return { prisma, db: prisma.db, audit, academic, service };
}

describe('UsersService: lists', () => {
  it("lists staff of the whole organization with their roles' branch names, searching", async () => {
    const { db, service } = setup();
    db.user.findMany.mockResolvedValue([row([{ branchId: BRANCH }, { branchId: null }])]);
    db.user.count.mockResolvedValue(1);
    const page = await service.list(
      ORG,
      { page: 1, pageSize: 20, search: 'ra', status: 'ACTIVE' } as never,
      admin,
    );
    expect(page.items[0].roles.map((r) => r.branch)).toEqual([{ id: BRANCH, name: 'Main' }, null]);
    const where = db.user.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ organizationId: ORG, kind: 'STAFF', status: 'ACTIVE' });
    expect(where.OR).toHaveLength(2);
  });

  it('limits a branch admin to staff with a role at their branches', async () => {
    const { db, academic, service } = setup();
    db.user.count.mockResolvedValue(0);
    await service.list(ORG, { page: 1, pageSize: 20 } as never, branchAdmin);
    expect(db.user.findMany.mock.calls[0][0].where.roles).toEqual({
      some: { branchId: { in: [BRANCH] } },
    });
    expect(academic.branches).not.toHaveBeenCalled();
  });

  it('gives one visible user, else 404', async () => {
    const { db, academic, service } = setup();
    db.user.findFirst.mockResolvedValue(row([{ branchId: 'gone' }]));
    academic.branches.mockResolvedValue([]);
    await expect(service.get(ORG, 'u2', admin)).resolves.toMatchObject({
      roles: [{ branch: { id: 'gone', name: '' } }],
    });
    db.user.findFirst.mockResolvedValue(null);
    await expect(service.get(ORG, 'u2', admin)).rejects.toThrow(NotFoundException);
  });
});

describe('UsersService: create', () => {
  const dto = (roles: { roleId: string; branchId?: string }[]) => ({
    name: 'Ravi',
    email: 'Ravi@X.in',
    password: 'Secret@123',
    roles,
  });

  it('creates a user with roles at their places, and logs one place', async () => {
    const { db, audit, service } = setup();
    db.role.findFirst.mockResolvedValue({
      id: 'r1',
      name: 'Faculty',
      permissions: ['students.student.view'],
      template: { assignable: true },
      templateKey: null,
    });
    db.user.create.mockResolvedValue(row([{ branchId: BRANCH }]));
    await service.create(ORG, dto([{ roleId: 'r1', branchId: BRANCH }]), branchAdmin);
    const data = db.user.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ email: 'ravi@x.in', passwordHash: 'hash:Secret@123' });
    expect(data.roles.create).toEqual([{ roleId: 'r1', organizationId: ORG, branchId: BRANCH }]);
    expect(audit.log.mock.calls[0][2]).toMatchObject({ action: 'create', branchId: BRANCH });
  });

  it('logs no single place for roles at different places', async () => {
    const { db, audit, academic, service } = setup();
    db.role.findFirst.mockResolvedValue({
      id: 'r1',
      name: 'Faculty',
      permissions: [],
      template: null,
      templateKey: null,
    });
    academic.branch.mockImplementation(
      async (_o, id) => ({ id, name: id, status: 'ACTIVE' }) as never,
    );
    db.user.create.mockResolvedValue(row([]));
    await service.create(
      ORG,
      dto([
        { roleId: 'r1', branchId: BRANCH },
        { roleId: 'r1', branchId: OTHER_BRANCH },
      ]),
      admin,
    );
    expect(audit.log.mock.calls[0][2].branchId).toBeNull();
  });

  it('refuses a role of another organization, a portal role, an admin role at a branch, an inactive branch', async () => {
    const { db, academic, service } = setup();
    db.role.findFirst.mockResolvedValue(null);
    await expect(service.create(ORG, dto([{ roleId: 'x' }]), admin)).rejects.toThrow(
      'Role not found',
    );
    db.role.findFirst.mockResolvedValue({
      id: 'p',
      name: 'Parent',
      permissions: [],
      template: { assignable: false },
    });
    await expect(service.create(ORG, dto([{ roleId: 'p' }]), admin)).rejects.toThrow(
      "from a student's record",
    );
    db.role.findFirst.mockResolvedValue({
      id: 'a',
      name: 'Organization admin',
      permissions: [],
      template: null,
      templateKey: 'org_admin',
    });
    await expect(
      service.create(ORG, dto([{ roleId: 'a', branchId: BRANCH }]), admin),
    ).rejects.toThrow('whole organization');
    db.role.findFirst.mockResolvedValue({
      id: 'r',
      name: 'Faculty',
      permissions: [],
      template: null,
      templateKey: null,
    });
    academic.branch.mockResolvedValue({ id: BRANCH, name: 'Old', status: 'INACTIVE' } as never);
    await expect(
      service.create(ORG, dto([{ roleId: 'r', branchId: BRANCH }]), admin),
    ).rejects.toThrow('Branch Old is inactive');
  });

  it("refuses a place outside the actor's reach, and permissions they don't have", async () => {
    const { db, service } = setup();
    db.role.findFirst.mockResolvedValue({
      id: 'r',
      name: 'Faculty',
      permissions: [],
      template: null,
      templateKey: null,
    });
    await expect(service.create(ORG, dto([{ roleId: 'r' }]), branchAdmin)).rejects.toThrow(
      "You can't add staff to",
    );
    db.role.findFirst.mockResolvedValue({
      id: 'r',
      name: 'Accountant',
      permissions: ['fees.fee.collect'],
      template: null,
      templateKey: null,
    });
    await expect(
      service.create(ORG, dto([{ roleId: 'r', branchId: BRANCH }]), branchAdmin),
    ).rejects.toThrow("it has permissions you don't have there");
  });
});

describe('UsersService: changes', () => {
  it('renames a user whose roles are all within reach', async () => {
    const { db, audit, service } = setup();
    db.user.findFirst.mockResolvedValue(row([{ branchId: BRANCH }]));
    db.user.update.mockResolvedValue(row([{ branchId: BRANCH }], { name: 'Ravi K' }));
    await expect(service.update(ORG, 'u2', { name: 'Ravi K' }, branchAdmin)).resolves.toMatchObject(
      { name: 'Ravi K' },
    );
    expect(audit.log.mock.calls[0][2]).toMatchObject({ action: 'update', branchId: BRANCH });
  });

  it("refuses to change someone with roles outside the actor's reach", async () => {
    const { db, service } = setup();
    db.user.findFirst.mockResolvedValue(row([{ branchId: BRANCH }, { branchId: OTHER_BRANCH }]));
    await expect(service.update(ORG, 'u2', { name: 'x' }, branchAdmin)).rejects.toThrow(
      ForbiddenException,
    );
    db.user.findFirst.mockResolvedValue(
      row([{ branchId: BRANCH, permissions: ['fees.fee.collect'] }]),
    );
    await expect(service.update(ORG, 'u2', { name: 'x' }, branchAdmin)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('deactivates and activates, keeping one active Organization admin', async () => {
    const { db, audit, service } = setup();
    db.user.findFirst.mockResolvedValue(row([{ branchId: null }]));
    db.user.update.mockResolvedValue(row([{ branchId: null }]));
    db.user.count.mockResolvedValue(1);
    await service.setStatus(ORG, 'u2', 'INACTIVE', admin);
    await service.setStatus(ORG, 'u2', 'ACTIVE', admin);
    expect(audit.log.mock.calls.map((c) => c[2].action)).toEqual(['deactivate', 'activate']);
    db.user.count.mockResolvedValue(0);
    await expect(service.setStatus(ORG, 'u2', 'INACTIVE', admin)).rejects.toThrow(
      'at least one active Organization admin',
    );
    expect(() => service.setStatus(ORG, admin.id, 'INACTIVE', admin)).toThrow(
      'You cannot deactivate yourself',
    );
  });

  it('issues a temporary password, ending their sessions; never for yourself', async () => {
    const { db, audit, service } = setup();
    db.user.findFirst.mockResolvedValue(row([{ branchId: BRANCH }]));
    const result = await service.resetPassword(ORG, 'u2', branchAdmin);
    expect(result.temporaryPassword).toMatch(/^[\w]{4}-[\w]{4}-[\w]{4}$/);
    expect(db.user.update.mock.calls[0][0].data).toMatchObject({
      mustChangePassword: true,
      lockedUntil: null,
    });
    expect(db.loginSession.updateMany).toHaveBeenCalled();
    expect(JSON.stringify(audit.log.mock.calls)).not.toContain(result.temporaryPassword);
    expect(() => service.resetPassword(ORG, branchAdmin.id, branchAdmin)).toThrow(
      BadRequestException,
    );
  });

  it("resets an organization admin's password for the super admin", async () => {
    const { db, service } = setup();
    db.user.findFirst.mockResolvedValue({ id: 'u2', name: 'Ravi', email: 'r@x.in' });
    await expect(
      service.resetOrganizationAdminPassword(ORG, 'u2', superAdmin()),
    ).resolves.toMatchObject({
      user: { id: 'u2' },
      temporaryPassword: expect.any(String),
    });
    db.user.findFirst.mockResolvedValue(null);
    await expect(service.resetOrganizationAdminPassword(ORG, 'u2', superAdmin())).rejects.toThrow(
      'No such admin',
    );
  });
});

describe('UsersService: roles', () => {
  const faculty = {
    id: 'r9',
    name: 'Faculty',
    permissions: ['students.student.view'],
    template: null,
    templateKey: null,
  };

  it('adds a role at a place', async () => {
    const { db, audit, service } = setup();
    db.user.findFirst.mockResolvedValue(row([{ branchId: BRANCH }]));
    db.role.findFirst.mockResolvedValue(faculty);
    await service.addRole(ORG, 'u2', { roleId: 'r9', branchId: BRANCH }, branchAdmin);
    expect(db.userRole.create.mock.calls[0][0].data).toEqual({
      userId: 'u2',
      roleId: 'r9',
      organizationId: ORG,
      branchId: BRANCH,
    });
    expect(audit.log.mock.calls[0][2]).toMatchObject({ action: 'add role', branchId: BRANCH });
  });

  it('refuses the same role at the same place twice', async () => {
    const { db, service } = setup();
    db.user.findFirst.mockResolvedValue(row([{ branchId: BRANCH }]));
    db.role.findFirst.mockResolvedValue({ ...faculty, id: 'r0' });
    await expect(
      service.addRole(ORG, 'u2', { roleId: 'r0', branchId: BRANCH }, branchAdmin),
    ).rejects.toThrow(ConflictException);
  });

  it('removes a role, keeping at least one role and one Organization admin', async () => {
    const { db, audit, service } = setup();
    db.user.findFirst.mockResolvedValue(
      row([
        { id: 'a1', branchId: BRANCH },
        { id: 'a2', branchId: BRANCH },
      ]),
    );
    db.user.findFirstOrThrow.mockResolvedValue(row([{ branchId: BRANCH }]));
    await service.removeRole(ORG, 'u2', 'a1', branchAdmin);
    expect(db.userRole.delete).toHaveBeenCalledWith({ where: { id: 'a1' } });
    expect(audit.log.mock.calls[0][2].action).toBe('remove role');

    db.user.findFirst.mockResolvedValue(row([{ id: 'a1', branchId: BRANCH }]));
    await expect(service.removeRole(ORG, 'u2', 'a1', branchAdmin)).rejects.toThrow(
      'at least one role',
    );
    await expect(service.removeRole(ORG, 'u2', 'nope', branchAdmin)).rejects.toThrow(
      NotFoundException,
    );

    db.user.findFirst.mockResolvedValue(
      row([
        { id: 'a1', branchId: null, templateKey: 'org_admin', permissions: [] },
        { id: 'a2', branchId: null },
      ]),
    );
    db.user.count.mockResolvedValue(0);
    await expect(service.removeRole(ORG, 'u2', 'a1', admin)).rejects.toThrow(
      'at least one active Organization admin',
    );
  });

  it("refuses to remove a role outside the actor's reach", async () => {
    const { db, service } = setup();
    db.user.findFirst.mockResolvedValue(
      row([
        { id: 'a1', branchId: OTHER_BRANCH },
        { id: 'a2', branchId: BRANCH },
      ]),
    );
    await expect(service.removeRole(ORG, 'u2', 'a1', branchAdmin)).rejects.toThrow(
      "You can't take away the Faculty role",
    );
  });
});

describe('temporary passwords', () => {
  it('are three groups of four, with upper and lower case and a digit', () => {
    for (let i = 0; i < 20; i++) {
      const password = generateTemporaryPassword();
      expect(password).toMatch(/^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/\d/);
    }
  });

  it('replace the password hash and end every session', async () => {
    const db = fakeDb();
    const password = await issueTemporaryPassword(db as never, 'u2');
    expect(bcrypt.hash).toHaveBeenCalledWith(password, 10);
    expect(db.loginSession.updateMany.mock.calls[0][0].where).toEqual({
      userId: 'u2',
      endedAt: null,
    });
  });
});

describe('controllers', () => {
  it('UsersController and OrganizationAdminsController hand every route to the service', async () => {
    const users = fake<UsersService>();
    const q = { page: 1, pageSize: 20 };
    await routes(new UsersController(users), users as never, [
      ['list', [ORG, q, admin], 'list', [ORG, q, admin]],
      ['create', [ORG, { name: 'x' }, admin], 'create', [ORG, { name: 'x' }, admin]],
      ['get', [ORG, 'u2', admin], 'get', [ORG, 'u2', admin]],
      ['update', [ORG, 'u2', { name: 'x' }, admin], 'update', [ORG, 'u2', { name: 'x' }, admin]],
      ['deactivate', [ORG, 'u2', admin], 'setStatus', [ORG, 'u2', 'INACTIVE', admin]],
      ['activate', [ORG, 'u3', admin], 'setStatus', [ORG, 'u3', 'ACTIVE', admin]],
      ['resetPassword', [ORG, 'u2', admin], 'resetPassword', [ORG, 'u2', admin]],
      [
        'addRole',
        [ORG, 'u2', { roleId: 'r' }, admin],
        'addRole',
        [ORG, 'u2', { roleId: 'r' }, admin],
      ],
      ['removeRole', [ORG, 'u2', 'a1', admin], 'removeRole', [ORG, 'u2', 'a1', admin]],
    ]);
    const sa = superAdmin();
    await routes(new OrganizationAdminsController(users), users as never, [
      ['resetAdminPassword', [ORG, 'u2', sa], 'resetOrganizationAdminPassword', [ORG, 'u2', sa]],
    ]);
  });
});
