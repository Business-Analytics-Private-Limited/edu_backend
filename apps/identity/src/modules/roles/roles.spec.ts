/**
 * Unit tests of roles (ADR-0017, ADR-0029): an organization's own roles and its copies of the
 * predefined roles, which only someone with the permission for the whole organization changes;
 * you can only give permissions you have; and the super admin's predefined roles, copied into
 * every organization.
 */
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import { ALL_PERMISSION_KEYS } from '@app/common/permissions';
import {
  BRANCH,
  fake,
  fakePrisma,
  ORG,
  routes,
  staff,
  superAdmin,
} from '@app/common/testing/fakes';
import { PredefinedRolesController } from './predefined-roles.controller';
import { PredefinedRolesService } from './predefined-roles.service';
import { PREDEFINED_ROLES } from './predefined-roles';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';

const MINE = [
  'access.role.create',
  'access.role.update',
  'access.role.delete',
  'students.student.view',
];
const admin = staff(MINE);

const role = (extra = {}) => ({
  id: 'r1',
  name: 'Clerk',
  description: null,
  permissions: ['students.student.view'],
  templateKey: null,
  customized: false,
  template: null,
  _count: { users: 0 },
  ...extra,
});

function setup() {
  const prisma = fakePrisma();
  const audit = fake<AuditService>();
  return { db: prisma.db, audit, service: new RolesService(prisma as never, audit) };
}

describe('RolesService', () => {
  it('shows the permission catalog with what the organization has switched on', () => {
    const catalog = setup().service.permissionCatalog(['students']);
    expect(catalog.find((r) => r.module === null)?.available).toBe(true);
    expect(catalog.find((r) => r.module === 'students')?.available).toBe(true);
    expect(catalog.find((r) => r.module === 'evaluation')?.available).toBe(false);
  });

  it('lists predefined roles first, in their order, then own roles', async () => {
    const { db, service } = setup();
    db.role.findMany.mockResolvedValue([
      role({ id: 'own', name: 'Clerk' }),
      role({
        id: 'p2',
        templateKey: 'principal',
        template: { sortOrder: 2, assignable: true, permissions: [] },
      }),
      role({
        id: 'p1',
        templateKey: 'org_admin',
        template: { sortOrder: 1, assignable: true, permissions: ['x'] },
      }),
    ]);
    const roles = await service.list(ORG);
    expect(roles.map((r) => r.id)).toEqual(['p1', 'p2', 'own']);
    expect(roles[0]).toMatchObject({
      predefined: true,
      editable: false,
      defaultPermissions: ['x'],
    });
    expect(roles[2]).toMatchObject({ predefined: false, editable: true, assignable: true });
  });

  it('gives one role, else 404', async () => {
    const { db, service } = setup();
    db.role.findFirst.mockResolvedValue(role());
    await expect(service.get(ORG, 'r1')).resolves.toMatchObject({ id: 'r1' });
    db.role.findFirst.mockResolvedValue(null);
    await expect(service.get(ORG, 'r1')).rejects.toThrow(NotFoundException);
  });

  it('creates a role with permissions the actor has', async () => {
    const { db, audit, service } = setup();
    db.role.create.mockResolvedValue(role());
    await service.create(
      ORG,
      { name: 'Clerk', permissions: ['students.student.view'] } as never,
      admin,
    );
    expect(db.role.create.mock.calls[0][0].data.organizationId).toBe(ORG);
    expect(audit.log.mock.calls[0][2].action).toBe('create');
  });

  it('refuses unknown permissions, ones the actor lacks, and a branch-only actor', () => {
    const { service } = setup();
    expect(() =>
      service.create(ORG, { name: 'x', permissions: ['nope.x.y'] } as never, admin),
    ).toThrow('Unknown permissions');
    expect(() =>
      service.create(
        ORG,
        { name: 'x', permissions: ['platform.organization.update'] } as never,
        admin,
      ),
    ).toThrow(ForbiddenException);
    expect(() =>
      service.create(
        ORG,
        { name: 'x', permissions: [] } as never,
        staff(MINE, { branchId: BRANCH }),
      ),
    ).toThrow('Roles are shared by the whole organization');
  });

  it('edits an own role', async () => {
    const { db, service } = setup();
    db.role.findFirst.mockResolvedValue(role());
    db.role.update.mockResolvedValue(role({ name: 'Office' }));
    await service.update(ORG, 'r1', { name: 'Office' } as never, admin);
    expect(db.role.update.mock.calls[0][0].data).toEqual({ name: 'Office' });
  });

  it("changes only a predefined role's permissions, marking it customized", async () => {
    const { db, audit, service } = setup();
    db.role.findFirst.mockResolvedValue(
      role({ templateKey: 'principal', template: { assignable: true, permissions: [] } }),
    );
    db.role.update.mockResolvedValue(role({ permissions: [] }));
    await service.update(ORG, 'r1', { permissions: [] } as never, admin);
    expect(db.role.update.mock.calls[0][0].data).toEqual({ permissions: [], customized: true });
    expect(audit.log.mock.calls[0][2].details).toMatchObject({ predefined: true });
    await expect(service.update(ORG, 'r1', { name: 'x' } as never, admin)).rejects.toThrow(
      'keeps its name',
    );
    await expect(service.update(ORG, 'r1', {} as never, admin)).rejects.toThrow(
      "Send the role's permissions",
    );
  });

  it('refuses to edit the Organization admin, portal roles and roles with permissions the actor lacks', async () => {
    const { db, service } = setup();
    db.role.findFirst.mockResolvedValue(
      role({ templateKey: 'org_admin', template: { assignable: true, permissions: [] } }),
    );
    await expect(service.update(ORG, 'r1', { permissions: [] } as never, admin)).rejects.toThrow(
      'always has every permission',
    );
    db.role.findFirst.mockResolvedValue(
      role({ templateKey: 'parent', template: { assignable: false, permissions: [] } }),
    );
    await expect(service.update(ORG, 'r1', { permissions: [] } as never, admin)).rejects.toThrow(
      'portal logins',
    );
    db.role.findFirst.mockResolvedValue(role({ permissions: ['fees.fee.collect'] }));
    await expect(service.update(ORG, 'r1', { name: 'x' } as never, admin)).rejects.toThrow(
      "This role has permissions you don't have",
    );
  });

  it('deletes an own role nobody has; never a predefined one', async () => {
    const { db, audit, service } = setup();
    db.role.findFirst.mockResolvedValue(role());
    db.userRole.count.mockResolvedValue(0);
    await expect(service.delete(ORG, 'r1', admin)).resolves.toEqual({ deleted: true });
    expect(audit.log.mock.calls[0][2].action).toBe('delete');
    db.userRole.count.mockResolvedValue(2);
    await expect(service.delete(ORG, 'r1', admin)).rejects.toThrow(
      'Some users still have this role',
    );
    db.role.findFirst.mockResolvedValue(role({ templateKey: 'principal' }));
    await expect(service.delete(ORG, 'r1', admin)).rejects.toThrow(
      'Predefined roles cannot be deleted',
    );
  });

  it("resets a predefined role to the platform's permissions", async () => {
    const { db, service } = setup();
    const template = { assignable: true, permissions: ['students.student.view'] };
    db.role.findFirst.mockResolvedValue(
      role({ templateKey: 'principal', template, customized: true, permissions: [] }),
    );
    db.role.update.mockResolvedValue(role({ templateKey: 'principal', template }));
    await expect(service.resetToDefault(ORG, 'r1', admin)).resolves.toMatchObject({
      customized: false,
    });
    expect(db.role.update.mock.calls[0][0].data).toEqual({
      permissions: template.permissions,
      customized: false,
    });
    db.role.findFirst.mockResolvedValue(role());
    await expect(service.resetToDefault(ORG, 'r1', admin)).rejects.toThrow(
      'Only predefined roles can be reset',
    );
  });
});

describe('PredefinedRolesService', () => {
  const sa = superAdmin();
  function predefined() {
    const prisma = fakePrisma();
    const audit = fake<AuditService>();
    return {
      prisma,
      db: prisma.db,
      audit,
      service: new PredefinedRolesService(prisma as never, audit),
    };
  }

  it('lists templates with how many organizations customized them', async () => {
    const { db, service } = predefined();
    db.roleTemplate.findMany.mockResolvedValue([{ key: 'principal' }, { key: 'director' }]);
    db.role.groupBy.mockResolvedValue([{ templateKey: 'principal', _count: 3 }]);
    await expect(service.listTemplates()).resolves.toEqual([
      { key: 'principal', customizedIn: 3 },
      { key: 'director', customizedIn: 0 },
    ]);
  });

  it('changes a template and every copy not customized', async () => {
    const { db, audit, service } = predefined();
    db.roleTemplate.findUnique.mockResolvedValue({ key: 'principal', permissions: [] });
    db.roleTemplate.update.mockResolvedValue({
      key: 'principal',
      permissions: ['students.student.view'],
    });
    db.role.updateMany.mockResolvedValue({ count: 4 });
    db.role.count.mockResolvedValue(1);
    await expect(
      service.updateTemplate('principal', ['students.student.view'], sa),
    ).resolves.toMatchObject({ customizedIn: 1 });
    expect(db.role.updateMany.mock.calls[0][0].where).toEqual({
      templateKey: 'principal',
      customized: false,
    });
    expect(audit.log.mock.calls[0][2].details).toMatchObject({
      organizations: 4,
      keptCustomized: 1,
    });
  });

  it('refuses the Organization admin, unknown permissions and unknown templates', async () => {
    const { db, service } = predefined();
    expect(() => service.updateTemplate('org_admin', [], sa)).toThrow(BadRequestException);
    expect(() => service.updateTemplate('principal', ['x.y.z'], sa)).toThrow('Unknown permissions');
    db.roleTemplate.findUnique.mockResolvedValue(null);
    await expect(service.updateTemplate('nope', [], sa)).rejects.toThrow(
      'No predefined role "nope"',
    );
  });

  it('resets a built-in template to its starting permissions', async () => {
    const { db, service } = predefined();
    db.roleTemplate.findUnique.mockResolvedValue({ key: 'principal', permissions: [] });
    db.role.updateMany.mockResolvedValue({ count: 0 });
    await service.resetTemplate('principal', sa);
    const wanted = PREDEFINED_ROLES.find((r) => r.key === 'principal')!.permissions;
    expect(db.roleTemplate.update.mock.calls[0][0].data.permissions).toEqual(
      expect.arrayContaining(wanted.slice(0, 1)),
    );
    expect(() => service.resetTemplate('custom_one', sa)).toThrow('Only the built-in roles');
  });

  it('creates a template and copies it into every organization', async () => {
    const { db, audit, service } = predefined();
    db.roleTemplate.findFirst.mockResolvedValue(null);
    db.roleTemplate.aggregate.mockResolvedValue({ _max: { sortOrder: 9 } });
    db.roleTemplate.create.mockImplementation(async ({ data }) => data);
    db.role.findMany.mockResolvedValue([{ organizationId: ORG }]);
    db.roleTemplate.findMany.mockResolvedValue([
      { key: 'exam_cell', name: 'Exam cell', description: '', permissions: [] },
    ]);
    db.role.create.mockResolvedValue({ id: 'r1' });
    const created = await service.createTemplate(
      { name: ' Exam cell! ', description: ' Marks ', permissions: [] } as never,
      sa,
    );
    expect(created).toMatchObject({
      key: 'exam_cell',
      name: 'Exam cell!',
      description: 'Marks',
      sortOrder: 10,
      customizedIn: 0,
    });
    expect(db.role.create.mock.calls[0][0].data).toMatchObject({
      organizationId: ORG,
      templateKey: 'exam_cell',
    });
    expect(audit.log.mock.calls[0][2].details).toMatchObject({ organizations: 1 });
  });

  it('refuses a template name without letters, a taken name and unknown permissions', async () => {
    const { db, service } = predefined();
    expect(() =>
      service.createTemplate({ name: 'x', description: '', permissions: ['bad'] } as never, sa),
    ).toThrow('Unknown permissions');
    await expect(
      service.createTemplate({ name: '!!!', description: '', permissions: [] } as never, sa),
    ).rejects.toThrow('letters or digits');
    db.roleTemplate.findFirst.mockResolvedValue({ key: 'principal' });
    await expect(
      service.createTemplate({ name: 'Principal', description: '', permissions: [] } as never, sa),
    ).rejects.toThrow('already');
  });

  it('deletes an own template nobody has', async () => {
    const { db, audit, service } = predefined();
    db.roleTemplate.findUnique.mockResolvedValue({
      key: 'exam_cell',
      name: 'Exam cell',
      builtIn: false,
    });
    db.userRole.count.mockResolvedValue(0);
    await expect(service.deleteTemplate('exam_cell', sa)).resolves.toEqual({ deleted: true });
    expect(db.role.deleteMany).toHaveBeenCalledWith({ where: { templateKey: 'exam_cell' } });
    expect(audit.log).toHaveBeenCalled();
    db.userRole.count.mockResolvedValue(3);
    await expect(service.deleteTemplate('exam_cell', sa)).rejects.toThrow(
      '3 user(s) still have this role',
    );
    db.roleTemplate.findUnique.mockResolvedValue({ key: 'principal', builtIn: true });
    await expect(service.deleteTemplate('principal', sa)).rejects.toThrow('cannot be deleted');
    db.roleTemplate.findUnique.mockResolvedValue(null);
    await expect(service.deleteTemplate('nope', sa)).rejects.toThrow(NotFoundException);
  });

  it('copies templates into an organization: updates copies, keeps customized permissions, renames a clash', async () => {
    const { db, service } = predefined();
    db.roleTemplate.findMany.mockResolvedValue([
      { key: 'principal', name: 'Principal', description: 'd', permissions: ['a'] },
      { key: 'director', name: 'Director', description: 'd', permissions: ['b'] },
      { key: 'clerk', name: 'Clerk', description: 'd', permissions: ['c'] },
    ]);
    db.role.findFirst.mockImplementation(async ({ where }) => {
      if (where.templateKey === 'principal') return { id: 'p', customized: false };
      if (where.templateKey === 'director') return { id: 'd', customized: true };
      if (where.name === 'Clerk') return { id: 'own', name: 'Clerk' };
      return null;
    });
    db.role.create.mockResolvedValue({ id: 'new' });
    await expect(service.copyToOrganization(db as never, ORG)).resolves.toEqual({
      principal: 'p',
      director: 'd',
      clerk: 'new',
    });
    const updates = db.role.update.mock.calls.map((c) => c[0]);
    expect(updates[0].data).toEqual({ name: 'Principal', description: 'd', permissions: ['a'] });
    expect(updates[1].data).toEqual({ name: 'Director', description: 'd' });
    expect(updates[2]).toEqual({ where: { id: 'own' }, data: { name: 'Clerk (own)' } });
  });

  it('brings templates up to date at start, giving the Organization admin every permission', async () => {
    const { db, service } = predefined();
    db.roleTemplate.findUnique.mockImplementation(async ({ where }) =>
      where.key === 'principal'
        ? null
        : { key: where.key, permissions: ['students.student.view', 'gone.x.y'] },
    );
    db.roleTemplate.findMany.mockImplementation(async (args) =>
      args?.where?.builtIn === false
        ? [{ key: 'exam_cell', permissions: ['gone.x.y'], sortOrder: 1 }]
        : [],
    );
    db.role.findMany.mockResolvedValue([{ organizationId: ORG }]);
    await service.onApplicationBootstrap();
    const created = db.roleTemplate.create.mock.calls.map((c) => c[0].data.key);
    expect(created).toEqual(['principal']);
    const orgAdmin = db.roleTemplate.update.mock.calls.find((c) => c[0].where.key === 'org_admin');
    expect(orgAdmin?.[0].data.permissions).toEqual(ALL_PERMISSION_KEYS);
    const custom = db.roleTemplate.update.mock.calls.find((c) => c[0].where.key === 'exam_cell');
    expect(custom?.[0].data).toEqual({ permissions: [], sortOrder: PREDEFINED_ROLES.length + 1 });
  });
});

describe('controllers', () => {
  it('hand every route to their service', async () => {
    const roles = fake<RolesService>();
    await routes(new RolesController(roles), roles as never, [
      ['list', [ORG], 'list', [ORG]],
      ['create', [ORG, { name: 'x' }, admin], 'create', [ORG, { name: 'x' }, admin]],
      ['get', [ORG, 'r1'], 'get', [ORG, 'r1']],
      ['update', [ORG, 'r1', { name: 'x' }, admin], 'update', [ORG, 'r1', { name: 'x' }, admin]],
      ['delete', [ORG, 'r1', admin], 'delete', [ORG, 'r1', admin]],
      ['reset', [ORG, 'r1', admin], 'resetToDefault', [ORG, 'r1', admin]],
    ]);
    roles.permissionCatalog.mockReturnValue([] as never);
    expect(new RolesController(roles).permissions(admin)).toEqual([]);

    const sa = superAdmin();
    const predefined = fake<PredefinedRolesService>();
    const controller = new PredefinedRolesController(predefined);
    await routes(controller, predefined as never, [
      ['list', [], 'listTemplates', []],
      ['update', ['principal', { permissions: [] }, sa], 'updateTemplate', ['principal', [], sa]],
      ['reset', ['principal', sa], 'resetTemplate', ['principal', sa]],
      ['create', [{ name: 'x' }, sa], 'createTemplate', [{ name: 'x' }, sa]],
      ['delete', ['x', sa], 'deleteTemplate', ['x', sa]],
    ]);
    expect(controller.permissions()).toBeDefined();
  });
});
