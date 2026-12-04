/**
 * Unit tests of academic years, the calendar (weekly off days and holidays), subjects and their
 * classes, syllabus chapters, the internal reads for other services, and the controllers.
 */
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { EvaluationClient } from '@app/common/clients/evaluation.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import type { TenantClient } from '@app/common/clients/tenant.client';
import {
  BRANCH,
  fake,
  fakePrisma,
  ORG,
  OTHER_BRANCH,
  routes,
  staff,
} from '@app/common/testing/fakes';
import { memoryDb } from '@app/common/testing/memory-db';
import { AcademicYearsService } from './academic-years.service';
import { AcademicController } from './academic.controller';
import { CalendarService } from './calendar.service';
import { ChaptersService } from './chapters.service';
import { InternalAcademicController } from './internal-academic.controller';
import { InternalAcademicService } from './internal-academic.service';
import type { StructureService } from './structure.service';
import { SubjectsCalendarController } from './subjects-calendar.controller';
import { SubjectsService } from './subjects.service';

const perms = (resource: string) =>
  ['view', 'create', 'update', 'delete'].map((a) => `academic.${resource}.${a}`);
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const branches = [
  { id: BRANCH, organizationId: ORG, name: 'Main', status: 'ACTIVE' },
  { id: OTHER_BRANCH, organizationId: ORG, name: 'North', status: 'INACTIVE' },
];

function env(seed: Parameters<typeof memoryDb>[0] = {}) {
  const db = memoryDb(
    { branch: branches, ...seed },
    { subject: { isActive: true }, chapter: { isActive: true } },
  );
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  return { db, prisma, audit };
}

describe('AcademicYearsService', () => {
  const admin = staff(perms('year'));
  function setup(years: Record<string, unknown>[] = []) {
    const e = env({
      academicYear: years.map((y) => ({ organizationId: ORG, status: 'PLANNED', ...y })),
    });
    const students = fake<StudentsClient>();
    students.usage.mockResolvedValue({ enrolments: 0 } as never);
    return {
      ...e,
      students,
      service: new AcademicYearsService(e.prisma as never, e.audit, students),
    };
  }
  const y2026 = {
    id: 'y26',
    name: '2026-27',
    startsOn: day('2026-06-01'),
    endsOn: day('2027-03-31'),
  };

  it('lists years newest first, and nothing for someone without the permission', async () => {
    const { service } = setup([
      y2026,
      { id: 'y27', name: '2027-28', startsOn: day('2027-06-01'), endsOn: day('2028-03-31') },
    ]);
    expect((await service.list(ORG, admin)).map((y) => y.name)).toEqual(['2027-28', '2026-27']);
    expect(await service.list(ORG, staff([]))).toEqual([]);
  });

  it('creates a year that starts before it ends and overlaps no other', async () => {
    const { db, audit, service } = setup([y2026]);
    await service.create(
      ORG,
      { name: '2027-28', startsOn: '2027-06-01', endsOn: '2028-03-31' },
      admin,
    );
    expect(db.rows.academicYear).toHaveLength(2);
    expect(audit.log.mock.calls[0][2].action).toBe('create');
    await expect(
      service.create(ORG, { name: 'x', startsOn: '2027-01-01', endsOn: '2027-07-01' }, admin),
    ).rejects.toThrow('These dates overlap the academic year 2026-27');
    expect(() =>
      service.create(ORG, { name: 'x', startsOn: '2030-06-01', endsOn: '2030-06-01' }, admin),
    ).toThrow('must start before it ends');
    expect(() =>
      service.create(
        ORG,
        { name: 'x', startsOn: '2030-06-01', endsOn: '2031-06-01' },
        staff(perms('year'), { branchId: BRANCH }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('changes a year, keeping the dates not given, but never a closed one', async () => {
    const { db, service } = setup([
      y2026,
      {
        id: 'old',
        name: '2025-26',
        status: 'CLOSED',
        startsOn: day('2025-06-01'),
        endsOn: day('2026-03-31'),
      },
    ]);
    await service.update(ORG, 'y26', { name: '2026-2027', endsOn: '2027-04-30' }, admin);
    expect(db.rows.academicYear[0]).toMatchObject({
      name: '2026-2027',
      startsOn: day('2026-06-01'),
      endsOn: day('2027-04-30'),
    });
    await expect(service.update(ORG, 'old', { name: 'x' }, admin)).rejects.toThrow(
      'A closed academic year',
    );
    await expect(service.update(ORG, 'none', { name: 'x' }, admin)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('activates a year and closes the previous one; an active one stays as it is', async () => {
    const { db, audit, service } = setup([
      { ...y2026, status: 'ACTIVE' },
      { id: 'y27', name: '2027-28', startsOn: day('2027-06-01'), endsOn: day('2028-03-31') },
    ]);
    await service.activate(ORG, 'y27', admin);
    expect(db.rows.academicYear.map((y) => y.status)).toEqual(['CLOSED', 'ACTIVE']);
    expect(audit.log.mock.calls[0][2].details).toMatchObject({ closedPrevious: true });
    expect(await service.activate(ORG, 'y27', admin)).toMatchObject({ status: 'ACTIVE' });
    await expect(service.activate(ORG, 'y26', admin)).rejects.toThrow(
      'cannot be made active again',
    );
  });

  it('deletes only a planned year without students', async () => {
    const { db, students, service } = setup([
      y2026,
      {
        id: 'act',
        name: 'A',
        status: 'ACTIVE',
        startsOn: day('2020-06-01'),
        endsOn: day('2021-03-31'),
      },
    ]);
    await expect(service.delete(ORG, 'act', admin)).rejects.toThrow('Only a planned academic year');
    students.usage.mockResolvedValueOnce({ enrolments: 2 } as never);
    await expect(service.delete(ORG, 'y26', admin)).rejects.toThrow('Students are already placed');
    expect(await service.delete(ORG, 'y26', admin)).toEqual({ deleted: true });
    expect(db.rows.academicYear).toHaveLength(1);
  });
});

describe('CalendarService', () => {
  const admin = staff(perms('calendar'));
  const branchAdmin = staff(perms('calendar'), { branchId: BRANCH });
  function setup(holidays: Record<string, unknown>[] = []) {
    const e = env({
      holiday: holidays.map((h) => ({ organizationId: ORG, branchId: null, ...h })),
    });
    const tenant = fake<TenantClient>();
    tenant.organization.mockResolvedValue({ id: ORG, weeklyOffDays: [0] } as never);
    return { ...e, tenant, service: new CalendarService(e.prisma as never, e.audit, tenant) };
  }

  it('sets the weekly off days once each, in order, with the days before in the audit log', async () => {
    const { audit, tenant, service } = setup();
    expect(await service.setWeeklyOff(ORG, { days: [6, 0, 6] }, admin)).toEqual({
      weeklyOffDays: [0, 6],
    });
    expect(tenant.updateSettings).toHaveBeenCalledWith(ORG, { weeklyOffDays: [0, 6] }, admin);
    expect(audit.log.mock.calls[0][2].details).toEqual({ before: [0], after: [0, 6] });
    await expect(service.setWeeklyOff(ORG, { days: [0] }, branchAdmin)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it("shows the organization's holidays and those of branches the user sees, in a range", async () => {
    const { service } = setup([
      { id: 'h1', name: 'Diwali', startsOn: day('2026-11-08'), endsOn: day('2026-11-09') },
      {
        id: 'h2',
        name: 'Main day',
        branchId: BRANCH,
        startsOn: day('2026-11-20'),
        endsOn: day('2026-11-20'),
      },
      {
        id: 'h3',
        name: 'North day',
        branchId: OTHER_BRANCH,
        startsOn: day('2026-11-21'),
        endsOn: day('2026-11-21'),
      },
      { id: 'h4', name: 'Pongal', startsOn: day('2027-01-14'), endsOn: day('2027-01-15') },
    ]);
    const view = await service.list(ORG, branchAdmin, { from: '2026-11-01', to: '2026-11-30' });
    expect(view.weeklyOffDays).toEqual([0]);
    expect(view.holidays.map((h) => h.name)).toEqual(['Diwali', 'Main day']);
    expect((await service.list(ORG, admin, {})).holidays).toHaveLength(4);
    expect(await service.list(ORG, staff([]), {})).toEqual({ weeklyOffDays: [], holidays: [] });
  });

  it('adds a holiday for the organization or a branch, one day or a range', async () => {
    const { db, audit, service } = setup();
    await service.createHoliday(ORG, { name: 'Diwali', startsOn: '2026-11-08' }, admin);
    await service.createHoliday(
      ORG,
      { name: 'Fest', startsOn: '2026-12-01', endsOn: '2026-12-03', branchId: BRANCH },
      branchAdmin,
    );
    expect(db.rows.holiday.map((h) => [h.branchId, h.endsOn])).toEqual([
      [null, day('2026-11-08')],
      [BRANCH, day('2026-12-03')],
    ]);
    expect(audit.log.mock.calls[1][2]).toMatchObject({ branchId: BRANCH });
  });

  it('refuses a holiday ending before it starts, at a closed branch, or out of reach', async () => {
    const { service } = setup();
    await expect(
      service.createHoliday(
        ORG,
        { name: 'x', startsOn: '2026-12-03', endsOn: '2026-12-01' },
        admin,
      ),
    ).rejects.toThrow('must start on or before');
    await expect(
      service.createHoliday(
        ORG,
        { name: 'x', startsOn: '2026-12-01', branchId: OTHER_BRANCH },
        admin,
      ),
    ).rejects.toThrow('inactive');
    await expect(
      service.createHoliday(ORG, { name: 'x', startsOn: '2026-12-01' }, branchAdmin),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.createHoliday(ORG, { name: 'x', startsOn: '2026-12-01', branchId: 'nope' }, admin),
    ).rejects.toThrow('Branch not found');
  });

  it('deletes a holiday at your place only', async () => {
    const { db, service } = setup([
      { id: 'h1', name: 'Diwali', startsOn: day('2026-11-08'), endsOn: day('2026-11-08') },
    ]);
    await expect(service.deleteHoliday(ORG, 'h1', branchAdmin)).rejects.toThrow(ForbiddenException);
    expect(await service.deleteHoliday(ORG, 'h1', admin)).toEqual({ deleted: true });
    expect(db.rows.holiday).toHaveLength(0);
    await expect(service.deleteHoliday(ORG, 'h1', admin)).rejects.toThrow('Holiday not found');
  });
});

describe('SubjectsService', () => {
  const admin = staff([...perms('subject'), ...perms('structure')]);
  const CLASSES = [
    {
      id: 'mpc',
      organizationId: ORG,
      parentId: null,
      branchId: null,
      level: 1,
      name: 'MPC',
      code: 'MPC',
      sortOrder: 0,
    },
    {
      id: 'sec',
      organizationId: ORG,
      parentId: 'mpc',
      branchId: BRANCH,
      level: 2,
      name: 'A',
      code: 'A',
      sortOrder: 0,
    },
  ];
  function setup() {
    const e = env({
      class: CLASSES,
      subject: [
        { id: 'maths', organizationId: ORG, name: 'Mathematics', code: 'MAT' },
        { id: 'phy', organizationId: ORG, name: 'Physics', code: 'PHY' },
        { id: 'old', organizationId: ORG, name: 'Old', code: 'OLD', isActive: false },
      ],
    });
    return { ...e, service: new SubjectsService(e.prisma as never, e.audit) };
  }

  it('lists, creates, updates and deletes subjects for the whole organization', async () => {
    const { db, audit, service } = setup();
    expect(await service.list(ORG, staff([]))).toEqual([]);
    expect((await service.list(ORG, admin)).map((s) => s.code)).toEqual(['MAT', 'OLD', 'PHY']);
    const chem = await service.create(ORG, { name: 'Chemistry', code: 'CHE' }, admin);
    await service.update(ORG, chem.id, { isActive: false }, admin);
    expect(db.rows.subject.find((s) => s.code === 'CHE')!.isActive).toBe(false);
    expect(await service.delete(ORG, chem.id, admin)).toEqual({ deleted: true });
    expect(audit.log.mock.calls.map((c) => c[2].action)).toEqual(['create', 'update', 'delete']);
    await expect(service.update(ORG, 'none', {}, admin)).rejects.toThrow('Subject not found');
    expect(() =>
      service.create(ORG, { name: 'x', code: 'X' }, staff(perms('subject'), { branchId: BRANCH })),
    ).toThrow(ForbiddenException);
  });

  it('refuses to delete a subject that classes use', async () => {
    const { service } = setup();
    await service.setForClass(ORG, 'mpc', { subjectIds: ['maths'] }, admin);
    await expect(service.delete(ORG, 'maths', admin)).rejects.toThrow(
      'Classes still have this subject',
    );
  });

  it('gives a section its own subjects and those inherited from above, with the ones in use to choose from', async () => {
    const { db, service } = setup();
    await service.setForClass(ORG, 'mpc', { subjectIds: ['maths'] }, admin);
    await service.setForClass(
      ORG,
      'sec',
      { subjectIds: ['phy'] },
      staff(perms('structure'), { branchId: BRANCH }),
    );
    // Relations are not joined in memory: answer the links with their subjects here.
    db.classSubject.findMany.mockResolvedValueOnce([
      { classId: 'mpc', subject: { id: 'maths' } },
      { classId: 'sec', subject: { id: 'phy' } },
    ]);
    const view = await service.forClass(ORG, 'sec', admin);
    expect(view.path).toEqual([{ id: 'mpc', name: 'MPC' }]);
    expect(view.own).toEqual([{ id: 'phy' }]);
    expect(view.inherited).toEqual([
      { subject: { id: 'maths' }, from: { id: 'mpc', name: 'MPC' } },
    ]);
    expect(view.available.map((s) => s.code)).toEqual(['MAT', 'PHY']);
  });

  it("hides a class from someone who can't see the structure, and a missing class", async () => {
    const { service } = setup();
    expect(() => service.forClass(ORG, 'sec', staff([]))).toThrow(NotFoundException);
    await expect(service.forClass(ORG, 'none', admin)).rejects.toThrow('Class not found');
  });

  it("refuses subjects of another organization, a missing class, and another branch's section", async () => {
    const { service } = setup();
    await expect(
      service.setForClass(ORG, 'mpc', { subjectIds: ['maths', 'elsewhere'] }, admin),
    ).rejects.toThrow("one of the organization's subjects");
    await expect(service.setForClass(ORG, 'none', { subjectIds: [] }, admin)).rejects.toThrow(
      'Class not found',
    );
    await expect(
      service.setForClass(
        ORG,
        'sec',
        { subjectIds: [] },
        staff(perms('structure'), { branchId: OTHER_BRANCH }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('ChaptersService', () => {
  const admin = staff(perms('subject'));
  function setup() {
    const e = env({
      subject: [{ id: 'maths', organizationId: ORG, name: 'Mathematics', code: 'MAT' }],
      chapter: [{ id: 'ch1', organizationId: ORG, subjectId: 'maths', name: 'Sets', sortOrder: 0 }],
    });
    const evaluation = fake<EvaluationClient>();
    evaluation.chapterUsage.mockResolvedValue(0 as never);
    return {
      ...e,
      evaluation,
      service: new ChaptersService(e.prisma as never, e.audit, evaluation),
    };
  }

  it("lists a subject's chapters, and hides them without the permission", async () => {
    const { service } = setup();
    expect(await service.list(ORG, 'maths', admin)).toMatchObject({
      subject: { code: 'MAT' },
      chapters: [{ name: 'Sets' }],
    });
    expect(() => service.list(ORG, 'maths', staff([]))).toThrow(NotFoundException);
    await expect(service.list(ORG, 'none', admin)).rejects.toThrow('Subject not found');
  });

  it('adds chapters after the existing ones, refusing names that repeat', async () => {
    const { db, service } = setup();
    expect(
      await service.add(ORG, 'maths', { names: [' Relations ', '', 'Functions'] }, admin),
    ).toEqual({ added: 2 });
    expect(db.rows.chapter.map((c) => [c.name, c.sortOrder])).toEqual([
      ['Sets', 0],
      ['Relations', 1],
      ['Functions', 2],
    ]);
    await expect(service.add(ORG, 'maths', { names: ['A', 'a'] }, admin)).rejects.toThrow(
      'appears twice',
    );
    await expect(service.add(ORG, 'maths', { names: ['SETS'] }, admin)).rejects.toThrow(
      ConflictException,
    );
  });

  it('renames or switches off a chapter, refusing a name the subject has', async () => {
    const { db, service } = setup();
    await service.add(ORG, 'maths', { names: ['Limits'] }, admin);
    await service.update(ORG, 'ch1', { name: 'Set theory', isActive: false }, admin);
    expect(db.rows.chapter[0]).toMatchObject({ name: 'Set theory', isActive: false });
    await service.update(ORG, 'ch1', { name: 'SET THEORY' }, admin);
    await expect(service.update(ORG, 'ch1', { name: 'limits' }, admin)).rejects.toThrow(
      'already has the chapter "Limits"',
    );
    await expect(service.update(ORG, 'none', {}, admin)).rejects.toThrow('Chapter not found');
  });

  it("reorders a subject's chapters, needing every one of them", async () => {
    const { db, service } = setup();
    await service.add(ORG, 'maths', { names: ['Limits'] }, admin);
    const limits = db.rows.chapter[1].id as string;
    expect(await service.reorder(ORG, 'maths', { chapterIds: [limits, 'ch1'] }, admin)).toEqual({
      reordered: 2,
    });
    expect(db.rows.chapter.map((c) => c.sortOrder)).toEqual([1, 0]);
    await expect(service.reorder(ORG, 'maths', { chapterIds: ['ch1'] }, admin)).rejects.toThrow(
      'List every chapter',
    );
  });

  it('deletes a chapter no exam covers', async () => {
    const { db, evaluation, service } = setup();
    evaluation.chapterUsage.mockResolvedValueOnce(2 as never);
    await expect(service.delete(ORG, 'ch1', admin)).rejects.toThrow(
      '2 exam subject(s) cover this chapter',
    );
    expect(await service.delete(ORG, 'ch1', admin)).toEqual({ deleted: true });
    expect(db.rows.chapter).toHaveLength(0);
    expect(() => service.delete(ORG, 'ch1', staff([]))).toThrow(ForbiddenException);
  });
});

describe('InternalAcademicService', () => {
  function setup() {
    const e = env({
      class: [{ id: 'c1', organizationId: ORG }],
      academicYear: [
        { id: 'y1', organizationId: ORG, startsOn: day('2026-06-01'), endsOn: day('2027-03-31') },
      ],
      subject: [
        { id: 's1', organizationId: ORG, name: 'B' },
        { id: 's2', organizationId: ORG, name: 'A', isActive: false },
      ],
      chapter: [{ id: 'ch1', organizationId: ORG, name: 'Sets', sortOrder: 0 }],
      classSubject: [{ organizationId: ORG, classId: 'c1', subjectId: 's1' }],
      holiday: [
        {
          organizationId: ORG,
          branchId: null,
          name: 'Diwali',
          startsOn: day('2026-11-08'),
          endsOn: day('2026-11-08'),
        },
        {
          organizationId: ORG,
          branchId: OTHER_BRANCH,
          name: 'North',
          startsOn: day('2026-11-09'),
          endsOn: day('2026-11-09'),
        },
      ],
    });
    return { ...e, service: new InternalAcademicService(e.prisma as never) };
  }

  it('reads classes, years, subjects, chapters and class subjects', async () => {
    const { service } = setup();
    expect(await service.classes(ORG)).toHaveLength(1);
    expect(await service.academicYears(ORG, ['y1'])).toHaveLength(1);
    expect(await service.academicYears(ORG)).toHaveLength(1);
    expect((await service.yearOn(ORG, day('2026-12-01'))).year).toMatchObject({ id: 'y1' });
    expect(await service.yearOn(ORG, day('2027-05-01'))).toEqual({ year: null });
    expect((await service.subjects(ORG)).map((s) => s.name)).toEqual(['A', 'B']);
    expect(await service.subjects(ORG, ['s1', 's2'], true)).toHaveLength(1);
    expect(await service.chapters(ORG, ['ch1'], true)).toHaveLength(1);
    expect(await service.classSubjects(ORG)).toHaveLength(1);
  });

  it("gives the organization's and the branch's holidays in a range", async () => {
    const { service } = setup();
    expect(
      (await service.holidays(ORG, BRANCH, day('2026-11-01'), day('2026-11-30'))).map(
        (h) => h.name,
      ),
    ).toEqual(['Diwali']);
  });
});

describe('Academic controllers', () => {
  const user = staff([]);
  it('hand every route to the services', async () => {
    const years = fake<AcademicYearsService>();
    const structure = fake<StructureService>();
    const academic = new AcademicController(years, structure);
    const body = { x: 1 } as never;
    await routes(academic, years as never, [
      ['listYears', [ORG, user], 'list', [ORG, user]],
      ['createYear', [ORG, body, user], 'create', [ORG, body, user]],
      ['updateYear', [ORG, 'y', body, user], 'update', [ORG, 'y', body, user]],
      ['activateYear', [ORG, 'y', user], 'activate', [ORG, 'y', user]],
      ['deleteYear', [ORG, 'y', user], 'delete', [ORG, 'y', user]],
    ]);
    await routes(academic, structure as never, [
      ['getStructure', [ORG, user], 'get', [ORG, user]],
      ['setLevelNames', [ORG, { names: ['a'] }, user], 'setLevelNames', [ORG, ['a'], user]],
      ['setSchoolClasses', [ORG, { codes: ['C1'] }, user], 'setSchoolClasses', [ORG, ['C1'], user]],
      ['setGroups', [ORG, { codes: ['MPC'] }, user], 'setGroups', [ORG, ['MPC'], user]],
      ['addStream', [ORG, body, user], 'addStream', [ORG, body, user]],
      [
        'renameStream',
        [ORG, 'MPC', 'JEE', { name: 'n' }, user],
        'renameStream',
        [ORG, 'MPC', 'JEE', 'n', user],
      ],
      ['deleteStream', [ORG, 'MPC', 'JEE', user], 'deleteStream', [ORG, 'MPC', 'JEE', user]],
      ['addCourse', [ORG, body, user], 'addCourse', [ORG, body, user]],
      ['addSpecialization', [ORG, 'c', body, user], 'addSpecialization', [ORG, 'c', body, user]],
      ['updateProgramme', [ORG, 'c', body, user], 'updateProgramme', [ORG, 'c', body, user]],
      ['deleteProgramme', [ORG, 'c', user], 'deleteProgramme', [ORG, 'c', user]],
      ['updateClass', [ORG, 'c', body, user], 'updateClass', [ORG, 'c', body, user]],
      ['deleteClass', [ORG, 'c', user], 'deleteClass', [ORG, 'c', user]],
      ['listSections', [ORG, BRANCH, user], 'listSections', [ORG, BRANCH, user]],
      ['createSection', [ORG, BRANCH, body, user], 'createSection', [ORG, BRANCH, body, user]],
      [
        'setBranchGroups',
        [ORG, BRANCH, { codes: ['MPC'] }, user],
        'setBranchGroups',
        [ORG, BRANCH, ['MPC'], user],
      ],
    ]);

    const subjects = fake<SubjectsService>();
    const calendar = fake<CalendarService>();
    const chapters = fake<ChaptersService>();
    const sc = new SubjectsCalendarController(subjects, calendar, chapters);
    await routes(sc, subjects as never, [
      ['listSubjects', [ORG, user], 'list', [ORG, user]],
      ['createSubject', [ORG, body, user], 'create', [ORG, body, user]],
      ['updateSubject', [ORG, 's', body, user], 'update', [ORG, 's', body, user]],
      ['deleteSubject', [ORG, 's', user], 'delete', [ORG, 's', user]],
      ['classSubjects', [ORG, 'c', user], 'forClass', [ORG, 'c', user]],
      ['setClassSubjects', [ORG, 'c', body, user], 'setForClass', [ORG, 'c', body, user]],
    ]);
    await routes(sc, chapters as never, [
      ['listChapters', [ORG, 's', user], 'list', [ORG, 's', user]],
      ['addChapters', [ORG, 's', body, user], 'add', [ORG, 's', body, user]],
      ['reorderChapters', [ORG, 's', body, user], 'reorder', [ORG, 's', body, user]],
      ['updateChapter', [ORG, 'ch', body, user], 'update', [ORG, 'ch', body, user]],
      ['deleteChapter', [ORG, 'ch', user], 'delete', [ORG, 'ch', user]],
    ]);
    await routes(sc, calendar as never, [
      ['getCalendar', [ORG, {}, user], 'list', [ORG, user, {}]],
      ['setWeeklyOff', [ORG, body, user], 'setWeeklyOff', [ORG, body, user]],
      ['createHoliday', [ORG, body, user], 'createHoliday', [ORG, body, user]],
      ['deleteHoliday', [ORG, 'h', user], 'deleteHoliday', [ORG, 'h', user]],
    ]);

    const internal = fake<InternalAcademicService>();
    await routes(new InternalAcademicController(internal), internal as never, [
      ['classes', [ORG], 'classes', [ORG]],
      ['yearOn', [ORG, { date: '2026-12-01T10:00:00Z' }], 'yearOn', [ORG, day('2026-12-01')]],
      ['academicYears', [ORG, { ids: ['y'] }], 'academicYears', [ORG, ['y']]],
      ['subjects', [ORG, { ids: ['s'], activeOnly: true }], 'subjects', [ORG, ['s'], true]],
      ['chapters', [ORG, {}], 'chapters', [ORG, undefined, undefined]],
      ['classSubjects', [ORG], 'classSubjects', [ORG]],
      [
        'holidays',
        [ORG, { branchId: BRANCH, from: '2026-11-01', to: '2026-11-30' }],
        'holidays',
        [ORG, BRANCH, day('2026-11-01'), day('2026-11-30')],
      ],
    ]);
  });
});
