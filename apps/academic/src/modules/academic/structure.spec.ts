/**
 * Unit tests of the academic structure (ADR-0030, ADR-0032, ADR-0033) on an in-memory database:
 * school classes, Intermediate groups and streams, degree courses and specializations with
 * their years, sections per branch, and the rules for editing and deleting classes.
 */
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { StudentsClient } from '@app/common/clients/students.client';
import type { TenantClient } from '@app/common/clients/tenant.client';
import type { OrganizationType } from '@app/common/organization-types';
import { BRANCH, fake, fakePrisma, ORG, OTHER_BRANCH, staff } from '@app/common/testing/fakes';
import { memoryDb, type MemoryDb } from '@app/common/testing/memory-db';
import { PRESETS } from './presets';
import { ensurePresets, StructureService } from './structure.service';

const ALL = ['view', 'create', 'update', 'delete'].map((a) => `academic.structure.${a}`);
const admin = staff(ALL);
const branchAdmin = staff(ALL, { branchId: BRANCH });

const CLASS_DEFAULTS = {
  organizationId: ORG,
  parentId: null,
  branchId: null,
  isActive: true,
  builtIn: false,
  placeholder: false,
  longTerm: false,
  sortOrder: 0,
  nextClassId: null,
};

function setup(type: OrganizationType, seed: Parameters<typeof memoryDb>[0] = {}) {
  const db = memoryDb(
    {
      branch: [
        { id: BRANCH, organizationId: ORG, name: 'Main', code: 'MAIN', status: 'ACTIVE' },
        { id: OTHER_BRANCH, organizationId: ORG, name: 'North', code: 'N', status: 'ACTIVE' },
      ],
      ...seed,
    },
    { class: CLASS_DEFAULTS },
  );
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  const tenant = fake<TenantClient>();
  tenant.organization.mockResolvedValue({
    id: ORG,
    type,
    levelNames: [...PRESETS[type].levels],
  } as never);
  const students = fake<StudentsClient>();
  students.usage.mockResolvedValue({ students: 0, currentStudents: 0, enrolments: 0 } as never);
  const service = new StructureService(prisma as never, audit, tenant, students);
  return { db, audit, tenant, students, service };
}

const classes = (db: MemoryDb, where: Record<string, unknown> = {}) =>
  db.rows.class.filter((c) => Object.entries(where).every(([k, v]) => c[k] === v));
const byCode = (db: MemoryDb, code: string, level?: number) =>
  db.rows.class.find((c) => c.code === code && (level === undefined || c.level === level))!;

async function intermediate(groups = ['MPC']) {
  const env = setup('INTERMEDIATE');
  await ensurePresets(env.db as never, { id: ORG, type: 'INTERMEDIATE' });
  await env.service.setGroups(ORG, groups, admin);
  return env;
}

describe('ensurePresets', () => {
  it('gives an Intermediate organization Junior → Senior and Long Term, once', async () => {
    const { db } = setup('INTERMEDIATE');
    await ensurePresets(db as never, { id: ORG, type: 'INTERMEDIATE' });
    await ensurePresets(db as never, { id: ORG, type: 'INTERMEDIATE' });
    expect(classes(db).map((c) => c.code)).toEqual(['JR', 'SR', 'LT']);
    expect(byCode(db, 'JR').nextClassId).toBe(byCode(db, 'SR').id);
    expect(byCode(db, 'LT').longTerm).toBe(true);
  });

  it('gives other types nothing', async () => {
    const { db } = setup('SCHOOL');
    await ensurePresets(db as never, { id: ORG, type: 'SCHOOL' });
    expect(db.rows.class ?? []).toEqual([]);
  });
});

describe('StructureService: startup repair', () => {
  it('checks the presets of every organization, and waits when Tenant is down', async () => {
    const { db, tenant, service } = setup('INTERMEDIATE');
    tenant.organizationIds.mockResolvedValue([ORG] as never);
    await service.onApplicationBootstrap();
    expect(classes(db)).toHaveLength(3);
    tenant.organizationIds.mockRejectedValue(new Error('down'));
    await expect(service.onApplicationBootstrap()).resolves.toBeUndefined();
  });
});

describe('StructureService: school', () => {
  it('ticks classes in order, each moving on to the next ticked one', async () => {
    const { db, audit, service } = setup('SCHOOL');
    expect(await service.setSchoolClasses(ORG, ['C10', 'C8', 'C9'], admin)).toEqual([
      'C8',
      'C9',
      'C10',
    ]);
    expect(byCode(db, 'C8').nextClassId).toBe(byCode(db, 'C9').id);
    expect(byCode(db, 'C10').nextClassId).toBeNull();
    expect(audit.log.mock.calls[0][2].action).toBe('set classes');
  });

  it('unticks an empty class, and refuses one with sections or students', async () => {
    const { db, students, service } = setup('SCHOOL');
    await service.setSchoolClasses(ORG, ['C8', 'C9'], admin);
    await service.setSchoolClasses(ORG, ['C8'], admin);
    expect(classes(db).map((c) => c.code)).toEqual(['C8']);
    expect(byCode(db, 'C8').nextClassId).toBeNull();

    db.rows.class.push({
      ...CLASS_DEFAULTS,
      id: 'sec',
      parentId: byCode(db, 'C8').id,
      branchId: BRANCH,
      level: 2,
      code: 'A',
      name: 'A',
    });
    await expect(service.setSchoolClasses(ORG, [], admin)).rejects.toThrow('Class 8 has sections');
    db.rows.class.pop();
    students.usage.mockResolvedValue({ enrolments: 4 } as never);
    await expect(service.setSchoolClasses(ORG, [], admin)).rejects.toThrow('has students');
  });

  it('refuses unknown classes, another type and a user without the permission', async () => {
    const { service } = setup('SCHOOL');
    await expect(service.setSchoolClasses(ORG, ['C13'], admin)).rejects.toThrow(
      'Unknown classes: C13',
    );
    expect(() => service.setSchoolClasses(ORG, ['C1'], branchAdmin)).toThrow(ForbiddenException);
    const other = setup('DEGREE');
    await expect(other.service.setSchoolClasses(ORG, ['C1'], admin)).rejects.toThrow(
      'This is for school organizations',
    );
  });
});

describe('StructureService: Intermediate groups and streams', () => {
  it('switches a group on under Junior and Senior, with the Regular stream, for every branch', async () => {
    const { db } = await intermediate(['MPC']);
    expect(classes(db, { code: 'MPC' })).toHaveLength(2);
    expect(classes(db, { code: 'REG' })).toHaveLength(2);
    expect(db.rows.branchGroup.map((g) => [g.branchId, g.groupCode])).toEqual([
      [BRANCH, 'MPC'],
      [OTHER_BRANCH, 'MPC'],
    ]);
  });

  it('switches a group off with its streams, for every branch, and keeps a group a branch unticked', async () => {
    const { db, service } = await intermediate(['MPC', 'BIPC']);
    db.rows.branchGroup = db.rows.branchGroup.filter(
      (g) => !(g.branchId === OTHER_BRANCH && g.groupCode === 'MPC'),
    );
    await service.setGroups(ORG, ['MPC'], admin);
    expect(classes(db, { code: 'BIPC' })).toHaveLength(0);
    expect(db.rows.branchGroup.map((g) => [g.branchId, g.groupCode])).toEqual([[BRANCH, 'MPC']]);
  });

  it('refuses unknown groups and missing years', async () => {
    const { service } = setup('INTERMEDIATE');
    await expect(service.setGroups(ORG, ['XYZ'], admin)).rejects.toThrow('Unknown groups: XYZ');
    await expect(service.setGroups(ORG, ['MPC'], admin)).rejects.toThrow(
      'The Intermediate years are missing',
    );
  });

  it('adds a stream under Junior and Senior, or a long-term one under Long Term', async () => {
    const { db, audit, service } = await intermediate(['MPC']);
    const made = await service.addStream(
      ORG,
      { groupCode: 'MPC', name: ' JEE Mains ', code: 'JEE' },
      admin,
    );
    expect(made).toHaveLength(2);
    expect(made[0]).toMatchObject({ name: 'JEE Mains', level: 3, longTerm: false });
    const lt = await service.addStream(
      ORG,
      { groupCode: 'MPC', name: 'JEE LT', code: 'JLT', longTerm: true },
      admin,
    );
    expect(lt).toHaveLength(1);
    expect(classes(db, { code: 'MPC' })).toHaveLength(3);
    expect(audit.log.mock.calls.at(-1)![2]).toMatchObject({
      entity: 'stream',
      details: { longTerm: true },
    });
  });

  it('refuses the Regular code, a group not switched on and a taken code', async () => {
    const { service } = await intermediate(['MPC']);
    await expect(
      service.addStream(ORG, { groupCode: 'MPC', name: 'x', code: 'reg' }, admin),
    ).rejects.toThrow('built-in Regular stream');
    await expect(
      service.addStream(ORG, { groupCode: 'BIPC', name: 'x', code: 'NEET' }, admin),
    ).rejects.toThrow('Switch the group BIPC on first');
    await service.addStream(ORG, { groupCode: 'MPC', name: 'JEE', code: 'JEE' }, admin);
    await expect(
      service.addStream(ORG, { groupCode: 'MPC', name: 'JEE', code: 'JEE' }, admin),
    ).rejects.toThrow(ConflictException);
  });

  it('renames and deletes a stream everywhere it appears, with an empty Long Term group', async () => {
    const { db, service } = await intermediate(['MPC']);
    const streams = await service.addStream(
      ORG,
      { groupCode: 'MPC', name: 'NEET LT', code: 'NLT', longTerm: true },
      admin,
    );
    // `parent: { code }` is a relation filter: the memory database doesn't join, so answer it here.
    db.class.findMany.mockResolvedValueOnce(streams);
    expect(await service.renameStream(ORG, 'MPC', 'NLT', ' Long NEET ', admin)).toEqual({
      renamed: 1,
    });
    expect(byCode(db, 'NLT').name).toBe('Long NEET');

    db.class.findMany.mockResolvedValueOnce([byCode(db, 'NLT')]);
    const ltGroup = classes(db, { code: 'MPC' }).find((c) => c.parentId === byCode(db, 'LT').id)!;
    db.class.findFirst.mockResolvedValueOnce({ ...ltGroup, _count: { children: 0 } });
    expect(await service.deleteStream(ORG, 'MPC', 'NLT', admin)).toEqual({ deleted: 1 });
    expect(classes(db, { code: 'MPC' })).toHaveLength(2);

    await expect(service.renameStream(ORG, 'MPC', 'NONE', 'x', admin)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('keeps a Long Term group that still has streams', async () => {
    const { db, service } = await intermediate(['MPC']);
    const streams = await service.addStream(
      ORG,
      { groupCode: 'MPC', name: 'A', code: 'A', longTerm: true },
      admin,
    );
    db.class.findMany.mockResolvedValueOnce(streams);
    db.class.findFirst.mockResolvedValueOnce({ id: 'g', _count: { children: 1 } });
    await service.deleteStream(ORG, 'MPC', 'A', admin);
    expect(db.class.delete).not.toHaveBeenCalledWith({ where: { id: 'g' } });
  });

  it('lets a branch run some groups, and keeps a group while the branch has sections under it', async () => {
    const { db, audit, service } = await intermediate(['MPC', 'BIPC']);
    expect(await service.setBranchGroups(ORG, BRANCH, ['MPC'], branchAdmin)).toEqual({
      branchId: BRANCH,
      groups: ['MPC'],
    });
    expect(
      db.rows.branchGroup.filter((g) => g.branchId === BRANCH).map((g) => g.groupCode),
    ).toEqual(['MPC']);
    expect(audit.log.mock.calls.at(-1)![2]).toMatchObject({
      action: 'set branch groups',
      branchId: BRANCH,
    });

    const reg = classes(db, { code: 'REG' })[0];
    await service.createSection(
      ORG,
      BRANCH,
      { parentId: reg.id as string, name: 'A', code: 'A' },
      branchAdmin,
    );
    await expect(service.setBranchGroups(ORG, BRANCH, [], branchAdmin)).rejects.toThrow(
      'Main still has sections under MPC',
    );
    await expect(service.setBranchGroups(ORG, BRANCH, ['HEC'], branchAdmin)).rejects.toThrow(
      'Not switched on for the organization: HEC',
    );
    await expect(service.setBranchGroups(ORG, OTHER_BRANCH, ['MPC'], branchAdmin)).rejects.toThrow(
      ForbiddenException,
    );
  });
});

describe('StructureService: courses and specializations', () => {
  it('adds a course with its own years behind a hidden "whole course" level', async () => {
    const { db, service } = setup('DEGREE');
    const course = await service.addCourse(ORG, { name: 'B.Com', code: 'BCOM', years: 3 }, admin);
    const whole = classes(db, { parentId: course.id })[0];
    expect(whole).toMatchObject({ placeholder: true, level: 2 });
    const years = classes(db, { parentId: whole.id });
    expect(years.map((y) => y.name)).toEqual(['1st Year', '2nd Year', '3rd Year']);
    expect(years[0].nextClassId).toBe(years[1].id);
    expect(years[2].nextClassId).toBeNull();
    await expect(service.addCourse(ORG, { name: 'x', code: 'BCOM' }, admin)).rejects.toThrow(
      'The code BCOM is already used here',
    );
  });

  it('replaces an empty "whole course" with the first specialization', async () => {
    const { db, service } = setup('ENGINEERING');
    const course = await service.addCourse(ORG, { name: 'B.Tech', code: 'BT', years: 4 }, admin);
    const cse = await service.addSpecialization(
      ORG,
      course.id,
      { name: 'CSE', code: 'CSE', years: 4 },
      admin,
    );
    expect(classes(db, { parentId: course.id }).map((c) => c.code)).toEqual(['CSE']);
    expect(classes(db, { parentId: cse.id }).map((c) => c.name)).toEqual([
      '1st Year',
      '2nd Year',
      '3rd Year',
      '4th Year',
    ]);
    await expect(
      service.addSpecialization(ORG, cse.id, { name: 'x', code: 'X', years: 1 }, admin),
    ).rejects.toThrow('Choose a course');
  });

  it('changes the years: more at the end, fewer only without sections', async () => {
    const { db, service } = setup('DEGREE');
    const course = await service.addCourse(ORG, { name: 'B.Sc', code: 'BSC', years: 2 }, admin);
    await service.updateProgramme(ORG, course.id, { years: 4, name: ' BSc ' }, admin);
    const whole = classes(db, { parentId: course.id })[0];
    expect(classes(db, { parentId: whole.id })).toHaveLength(4);
    expect(byCode(db, 'BSC').name).toBe('BSc');

    const fourth = byCode(db, 'Y4');
    db.rows.class.push({
      ...CLASS_DEFAULTS,
      id: 'sec',
      parentId: fourth.id,
      branchId: BRANCH,
      level: 4,
      code: 'A',
      name: 'A',
    });
    await expect(service.updateProgramme(ORG, course.id, { years: 3 }, admin)).rejects.toThrow(
      'has sections; delete them first to have 3 year(s)',
    );
    db.rows.class.pop();
    await service.updateProgramme(ORG, course.id, { years: 3 }, admin);
    expect(classes(db, { parentId: whole.id })).toHaveLength(3);
    expect(byCode(db, 'Y3').nextClassId).toBeNull();
  });

  it("gives a course years again, and refuses a course's years once it has specializations", async () => {
    const { db, service } = setup('DEGREE');
    const course = await service.addCourse(ORG, { name: 'BA', code: 'BA' }, admin);
    await service.updateProgramme(ORG, course.id, { years: 2 }, admin);
    expect(classes(db, { placeholder: true })).toHaveLength(1);
    await service.addSpecialization(
      ORG,
      course.id,
      { name: 'History', code: 'HIS', years: 3 },
      admin,
    );
    await expect(service.updateProgramme(ORG, course.id, { years: 2 }, admin)).rejects.toThrow(
      'BA has specializations',
    );
  });

  it('renames a specialization with a free code, and refuses a section or year', async () => {
    const { db, service } = setup('DEGREE');
    const course = await service.addCourse(ORG, { name: 'BA', code: 'BA' }, admin);
    const his = await service.addSpecialization(
      ORG,
      course.id,
      { name: 'History', code: 'HIS', years: 1 },
      admin,
    );
    await service.addSpecialization(
      ORG,
      course.id,
      { name: 'Economics', code: 'ECO', years: 1 },
      admin,
    );
    await service.updateProgramme(ORG, his.id, { code: 'HST', years: 2 }, admin);
    expect(byCode(db, 'HST').level).toBe(2);
    await expect(service.updateProgramme(ORG, his.id, { code: 'ECO' }, admin)).rejects.toThrow(
      ConflictException,
    );
    await expect(
      service.updateProgramme(ORG, byCode(db, 'Y1').id as string, { name: 'x' }, admin),
    ).rejects.toThrow('Choose a course or a specialization');
  });

  it('deletes a course with everything under it, only while it has no sections', async () => {
    const { db, audit, service } = setup('DEGREE');
    const course = await service.addCourse(ORG, { name: 'BA', code: 'BA', years: 2 }, admin);
    const year = byCode(db, 'Y1');
    db.rows.class.push({
      ...CLASS_DEFAULTS,
      id: 'sec',
      parentId: year.id,
      branchId: BRANCH,
      level: 4,
      code: 'A',
      name: 'A',
    });
    await expect(service.deleteProgramme(ORG, course.id, admin)).rejects.toThrow(
      'BA has 1 section(s), e.g. BA › 1st Year › A',
    );
    db.rows.class.pop();
    expect(await service.deleteProgramme(ORG, course.id, admin)).toEqual({ deleted: true });
    expect(db.rows.class).toHaveLength(0);
    expect(db.classSubject.deleteMany).toHaveBeenCalled();
    expect(audit.log.mock.calls.at(-1)![2]).toMatchObject({ action: 'delete', entity: 'course' });
  });
});

describe('StructureService: reading', () => {
  it('shows the structure with built-in choices and section counts', async () => {
    const { service } = setup('SCHOOL');
    await service.setSchoolClasses(ORG, ['C1'], admin);
    const c1 = (await service.get(ORG, admin)).classes[0];
    await service.createSection(ORG, BRANCH, { parentId: c1.id, name: 'A', code: 'A' }, admin);
    const view = await service.get(ORG, admin);
    expect(view).toMatchObject({ type: 'SCHOOL', yearLevel: 1, sectionLevel: 2, branchGroups: {} });
    expect(view.builtIn.find((c) => c.code === 'C1')!.enabled).toBe(true);
    expect(view.sectionCounts[c1.id]).toBe(1);
  });

  it("shows Intermediate groups and each branch's groups, and degree types without built-ins", async () => {
    const { service } = await intermediate(['MPC']);
    const view = await service.get(ORG, branchAdmin);
    expect(view.builtIn.find((g) => g.code === 'MPC')!.enabled).toBe(true);
    expect(view.branchGroups).toEqual({ [BRANCH]: ['MPC'], [OTHER_BRANCH]: ['MPC'] });
    expect((await setup('DEGREE').service.get(ORG, admin)).builtIn).toEqual([]);
  });

  it('hides the structure from someone without the permission', () => {
    const { service } = setup('SCHOOL');
    expect(() => service.get(ORG, staff([]))).toThrow(NotFoundException);
  });

  it("lists a branch's sections with their place, hiding other branches", async () => {
    const { service } = setup('SCHOOL');
    await service.setSchoolClasses(ORG, ['C2', 'C1'], admin);
    const [c1, c2] = (await service.get(ORG, admin)).classes;
    await service.createSection(ORG, BRANCH, { parentId: c2.id, name: 'A', code: 'A' }, admin);
    await service.createSection(ORG, BRANCH, { parentId: c1.id, name: 'B', code: 'B' }, admin);
    const list = await service.listSections(ORG, BRANCH, branchAdmin);
    expect(list.sections.map((s) => s.path)).toEqual(['Class 1', 'Class 2']);
    expect(list.branch).toEqual({ id: BRANCH, name: 'Main', status: 'ACTIVE' });
    await expect(service.listSections(ORG, OTHER_BRANCH, branchAdmin)).rejects.toThrow(
      'Branch not found',
    );
  });
});

describe('StructureService: level names', () => {
  it('renames the levels, never adding or removing one', async () => {
    const { tenant, service } = setup('SCHOOL');
    expect(await service.setLevelNames(ORG, [' Standard ', 'Division'], admin)).toEqual({
      levels: ['Standard', 'Division'],
    });
    expect(tenant.updateSettings).toHaveBeenCalledWith(
      ORG,
      { levelNames: ['Standard', 'Division'] },
      admin,
    );
    await expect(service.setLevelNames(ORG, ['One'], admin)).rejects.toThrow('has 2 levels');
    expect(() => service.setLevelNames(ORG, ['', 'x'], admin)).toThrow('A level needs a name');
  });
});

describe('StructureService: sections and classes', () => {
  async function school() {
    const env = setup('SCHOOL');
    await env.service.setSchoolClasses(ORG, ['C1', 'C2'], admin);
    return { ...env, c1: byCode(env.db, 'C1'), c2: byCode(env.db, 'C2') };
  }

  it('creates a section under a class, at your branch only', async () => {
    const { db, audit, service, c1 } = await school();
    const section = await service.createSection(
      ORG,
      BRANCH,
      { parentId: c1.id as string, name: ' A ', code: 'A' },
      branchAdmin,
    );
    expect(section).toMatchObject({ branchId: BRANCH, level: 2, name: 'A', parentId: c1.id });
    expect(audit.log.mock.calls.at(-1)![2]).toMatchObject({ entity: 'section', branchId: BRANCH });
    // The same code at another branch is fine; at the same branch it is taken.
    await service.createSection(
      ORG,
      OTHER_BRANCH,
      { parentId: c1.id as string, name: 'A', code: 'A' },
      admin,
    );
    await expect(
      service.createSection(
        ORG,
        BRANCH,
        { parentId: c1.id as string, name: 'A', code: 'A' },
        admin,
      ),
    ).rejects.toThrow(ConflictException);
    await expect(
      service.createSection(
        ORG,
        OTHER_BRANCH,
        { parentId: c1.id as string, name: 'B', code: 'B' },
        branchAdmin,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(classes(db, { level: 2 })).toHaveLength(2);
  });

  it('refuses a section in the wrong place, under a class not in use, or at a closed branch', async () => {
    const { db, service, c1 } = await school();
    const sec = await service.createSection(
      ORG,
      BRANCH,
      { parentId: c1.id as string, name: 'A', code: 'A' },
      admin,
    );
    await expect(
      service.createSection(ORG, BRANCH, { parentId: sec.id, name: 'x', code: 'X' }, admin),
    ).rejects.toThrow('A section sits under a Class');
    c1.isActive = false;
    await expect(
      service.createSection(
        ORG,
        BRANCH,
        { parentId: c1.id as string, name: 'x', code: 'X' },
        admin,
      ),
    ).rejects.toThrow('Class 1 is not in use');
    db.rows.branch[0].status = 'INACTIVE';
    await expect(
      service.createSection(
        ORG,
        BRANCH,
        { parentId: c1.id as string, name: 'x', code: 'X' },
        admin,
      ),
    ).rejects.toThrow('inactive');
    await expect(
      service.createSection(ORG, BRANCH, { parentId: 'nope', name: 'x', code: 'X' }, admin),
    ).rejects.toThrow();
  });

  it("refuses an Intermediate section under a group the branch doesn't run", async () => {
    const { db, service } = await intermediate(['MPC']);
    db.rows.branchGroup = db.rows.branchGroup.filter((g) => g.branchId !== BRANCH);
    const reg = classes(db, { code: 'REG' })[0];
    await expect(
      service.createSection(
        ORG,
        BRANCH,
        { parentId: reg.id as string, name: 'A', code: 'A' },
        admin,
      ),
    ).rejects.toThrow("Main doesn't run MPC");
  });

  it('renames a class, sets its next year, and keeps built-in codes', async () => {
    const { db, service, c1, c2 } = await school();
    await service.updateClass(ORG, c2.id as string, { nextClassId: c1.id as string }, admin);
    expect(byCode(db, 'C2').nextClassId).toBe(c1.id);
    await service.updateClass(ORG, c1.id as string, { nextClassId: null } as never, admin);
    expect(byCode(db, 'C1').nextClassId).toBeNull();
    await expect(service.updateClass(ORG, c1.id as string, { code: 'X' }, admin)).rejects.toThrow(
      'A built-in class keeps its code',
    );
    await expect(
      service.updateClass(ORG, c1.id as string, { nextClassId: c1.id as string }, admin),
    ).rejects.toThrow('Students move on to another Class');
  });

  it("refuses a section's next year and a long-term one", async () => {
    const { db, service, c1 } = await school();
    const sec = await service.createSection(
      ORG,
      BRANCH,
      { parentId: c1.id as string, name: 'A', code: 'A' },
      admin,
    );
    await expect(
      service.updateClass(ORG, sec.id, { nextClassId: null } as never, admin),
    ).rejects.toThrow('Only a Class has a next one');
    byCode(db, 'C2').longTerm = true;
    await expect(
      service.updateClass(
        ORG,
        c1.id as string,
        { nextClassId: byCode(db, 'C2').id as string },
        admin,
      ),
    ).rejects.toThrow('Long Term students complete after one year');
  });

  it("changes a section's code to a free one, at your branch only", async () => {
    const { service, c1 } = await school();
    const a = await service.createSection(
      ORG,
      BRANCH,
      { parentId: c1.id as string, name: 'A', code: 'A' },
      admin,
    );
    await service.createSection(
      ORG,
      BRANCH,
      { parentId: c1.id as string, name: 'B', code: 'B' },
      admin,
    );
    expect(
      await service.updateClass(ORG, a.id, { code: 'A1', name: 'A1' }, branchAdmin),
    ).toMatchObject({ code: 'A1' });
    await expect(service.updateClass(ORG, a.id, { code: 'B' }, branchAdmin)).rejects.toThrow(
      ConflictException,
    );
    await expect(
      service.updateClass(ORG, a.id, { name: 'x' }, staff(ALL, { branchId: OTHER_BRANCH })),
    ).rejects.toThrow(ForbiddenException);
  });

  it('deletes an empty section, but not a built-in class, one with students, or a missing one', async () => {
    const { db, students, service, c1 } = await school();
    const a = await service.createSection(
      ORG,
      BRANCH,
      { parentId: c1.id as string, name: 'A', code: 'A' },
      admin,
    );
    await expect(service.deleteClass(ORG, c1.id as string, admin)).rejects.toThrow(
      'comes with the structure',
    );
    students.usage.mockResolvedValueOnce({ enrolments: 1 } as never);
    await expect(service.deleteClass(ORG, a.id, admin)).rejects.toThrow(
      'has students (now or in the past)',
    );
    expect(await service.deleteClass(ORG, a.id, admin)).toEqual({ deleted: true });
    expect(classes(db, { level: 2 })).toHaveLength(0);
    await expect(service.deleteClass(ORG, a.id, admin)).rejects.toThrow('Class not found');
  });

  it('refuses a degree structure step in a school', async () => {
    const { service } = setup('SCHOOL');
    await expect(service.addCourse(ORG, { name: 'BA', code: 'BA' }, admin)).rejects.toThrow(
      BadRequestException,
    );
  });
});
