/**
 * Unit tests of the Evaluation module, part 1 (ADR-0035, ADR-0037) on an in-memory database:
 * exam types, grading schemes, exams (who sees and changes them, dates, subjects, chapters),
 * entering and uploading marks, and results with ranks and grades; intermediate (+2) exams
 * (ADR-0041): exam type patterns, negative marks, no pass marks, subject ranks, old sheets.
 */
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { IdentityClient } from '@app/common/clients/identity.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import {
  academicWorld,
  CLASS_1,
  MATHS,
  OTHER_SECTION,
  SCIENCE,
  SECTION_A,
  SECTION_B,
  YEAR,
} from '@app/common/testing/academic-world';
import {
  BRANCH,
  fake,
  fakePrisma,
  ORG,
  OTHER_BRANCH,
  OTHER_ORG,
  staff,
} from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { ExamTypesService } from './exam-types.service';
import { ExamsService } from './exams.service';
import { bandsProblem, gradeOf, gradesOf, toScheme } from './grading';
import { GradingSchemesService } from './grading-schemes.service';
import { average, MarksService } from './marks.service';

const EVALUATION = [
  'evaluation.exam.view',
  'evaluation.exam.create',
  'evaluation.exam.update',
  'evaluation.exam.delete',
  'evaluation.marks.view',
  'evaluation.marks.enter',
  'evaluation.marks.import',
  'evaluation.settings.view',
  'evaluation.settings.update',
];
const admin = staff(EVALUATION);
const mainAdmin = staff(EVALUATION, { branchId: BRANCH });
const northAdmin = staff(EVALUATION, { branchId: OTHER_BRANCH });

/** Students placed during the exam: Ravi and Sita in A, Anil in B, Gita at the other branch. */
const PLACEMENTS = [
  {
    studentId: 'ravi',
    admissionNo: 'A1',
    fullName: 'Ravi',
    rollNo: '1',
    classId: SECTION_A,
    branchId: BRANCH,
  },
  {
    studentId: 'sita',
    admissionNo: 'A2',
    fullName: 'Sita',
    rollNo: '2',
    classId: SECTION_A,
    branchId: BRANCH,
  },
  {
    studentId: 'anil',
    admissionNo: 'B1',
    fullName: 'Anil',
    rollNo: '1',
    classId: SECTION_B,
    branchId: BRANCH,
  },
  {
    studentId: 'gita',
    admissionNo: 'N1',
    fullName: 'Gita',
    rollNo: '1',
    classId: OTHER_SECTION,
    branchId: OTHER_BRANCH,
  },
];

function setup() {
  const world = academicWorld();
  const db = memoryDb(
    {
      examType: [
        { id: 'wt', organizationId: ORG, name: 'Weekly test', code: 'WT', sortOrder: 1 },
        { id: 'off', organizationId: ORG, name: 'Old type', code: 'OLD', isActive: false },
      ],
      gradingScheme: [{ id: 'cbse', organizationId: ORG, name: 'CBSE', isDefault: true }],
      gradingBand: [
        {
          gradingSchemeId: 'cbse',
          organizationId: ORG,
          grade: 'A',
          minPercentage: 75,
          gradePoint: 10,
          remark: 'Excellent',
        },
        {
          gradingSchemeId: 'cbse',
          organizationId: ORG,
          grade: 'B',
          minPercentage: 35,
          gradePoint: 6,
          remark: null,
        },
        {
          gradingSchemeId: 'cbse',
          organizationId: ORG,
          grade: 'C',
          minPercentage: 0,
          gradePoint: 0,
          remark: 'Needs help',
        },
      ],
    },
    schemaOf('evaluation'),
  );
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  const students = fake<StudentsClient>();
  students.placementsDuring.mockImplementation(async (_org, _year, classIds: string[]) =>
    PLACEMENTS.filter((p) => classIds.includes(p.classId)),
  );
  students.byAdmissionNos.mockImplementation(async (_org, numbers: string[]) =>
    PLACEMENTS.filter((p) => numbers.some((n) => n.toUpperCase() === p.admissionNo)).map((p) => ({
      ...p,
      id: p.studentId,
      status: 'ACTIVE',
    })),
  );
  const identity = fake<IdentityClient>();
  identity.userNames.mockResolvedValue(new Map([[admin.id, 'Asha Rao']]) as never);
  const exams = new ExamsService(prisma as never, audit, world.tenant, world.academic, students);
  const marks = new MarksService(
    prisma as never,
    audit,
    world.tenant,
    identity,
    world.academic,
    students,
  );
  return {
    world,
    db,
    audit,
    students,
    identity,
    exams,
    marks,
    types: new ExamTypesService(prisma as never, audit, world.academic),
    schemes: new GradingSchemesService(prisma as never, audit),
  };
}

const subjects = [
  { subjectId: MATHS, maxMarks: 100, passMarks: 35, examDate: '2026-09-10', portion: ' Ch 1-4 ' },
  { subjectId: SCIENCE, maxMarks: 50, passMarks: 18 },
];
const newExam = (extra: Record<string, unknown> = {}) =>
  ({
    examTypeId: 'wt',
    academicYearId: YEAR,
    name: ' Unit test 1 ',
    classId: CLASS_1,
    startsOn: '2026-09-10',
    endsOn: '2026-09-12',
    subjects,
    ...extra,
  }) as never;

async function withExam(extra: Record<string, unknown> = {}) {
  const env = setup();
  const { id } = await env.exams.create(ORG, newExam(extra), admin);
  return { ...env, examId: id };
}

describe('grading', () => {
  const scheme = toScheme({
    id: 's',
    name: 'S',
    bands: [
      { grade: 'C', minPercentage: '0', gradePoint: '0', remark: null },
      { grade: 'A', minPercentage: '75', gradePoint: '10', remark: 'Top' },
    ],
  });
  const maths = {
    examSubjectId: 'es',
    subjectId: 'm',
    code: 'M',
    name: 'M',
    maxMarks: 100,
    passMarks: 35,
    examDate: null,
    portion: null,
    chapters: [],
  };

  it('sorts bands and finds the band of a percentage', () => {
    expect(scheme.bands.map((b) => b.grade)).toEqual(['A', 'C']);
    expect(gradeOf(scheme, 75).grade).toBe('A');
    expect(gradeOf(scheme, 74.99).grade).toBe('C');
    expect(gradeOf(scheme, -1).grade).toBe('C');
  });

  it('grades subjects (absent = 0 %, exempt none), overall and the GPA', () => {
    const cells = new Map<
      string,
      { status: 'PRESENT' | 'ABSENT' | 'EXEMPT'; marks: number | null }
    >([['m', { status: 'PRESENT', marks: 80 }]]);
    expect(gradesOf(scheme, [maths], cells, 80)).toEqual({
      subjectGrades: { m: 'A' },
      grade: 'A',
      gradeRemark: 'Top',
      gpa: 10,
    });
    cells.set('m', { status: 'ABSENT', marks: null });
    expect(gradesOf(scheme, [maths], cells, null)).toMatchObject({
      subjectGrades: { m: 'C' },
      grade: null,
      gpa: 0,
    });
    cells.set('m', { status: 'EXEMPT', marks: null });
    expect(gradesOf(scheme, [maths], cells, null).gpa).toBeNull();
    expect(gradesOf(null, [maths], cells, 50)).toEqual({
      subjectGrades: {},
      grade: null,
      gradeRemark: null,
      gpa: null,
    });
    const noPoints = { ...scheme, bands: scheme.bands.map((b) => ({ ...b, gradePoint: null })) };
    expect(
      gradesOf(noPoints, [maths], new Map([['m', { status: 'PRESENT' as const, marks: 90 }]]), 90)
        .gpa,
    ).toBeNull();
  });

  it('checks bands', () => {
    expect(
      bandsProblem([
        { grade: 'A', minPercentage: 50 },
        { grade: 'a', minPercentage: 0 },
      ]),
    ).toBe('A grade appears twice');
    expect(
      bandsProblem([
        { grade: 'A', minPercentage: 0 },
        { grade: 'B', minPercentage: 0 },
      ]),
    ).toBe('Two grades start at the same percentage');
    expect(bandsProblem([{ grade: 'A', minPercentage: 50 }])).toContain('must start at 0 %');
    expect(bandsProblem([{ grade: 'A', minPercentage: 0 }])).toBeNull();
    expect(average([null, 50, 75])).toBe(62.5);
    expect(average([null])).toBeNull();
  });
});

describe('ExamTypesService', () => {
  it('lists, adds, changes and deletes unused types', async () => {
    const { db, audit, types } = setup();
    expect((await types.list(ORG, admin)).map((t) => [t.code, t.examCount])).toEqual([
      ['OLD', 0],
      ['WT', 0],
    ]);
    expect(await types.list(ORG, staff([]))).toEqual([]);
    const ht = await types.create(
      ORG,
      { name: ' Half yearly ', code: ' hy ', description: ' ' } as never,
      admin,
    );
    expect(ht).toMatchObject({ name: 'Half yearly', code: 'HY', description: null, sortOrder: 0 });
    await types.update(
      ORG,
      ht.id,
      { code: 'h1', description: ' Mid year ', isActive: false } as never,
      admin,
    );
    expect(db.rows.examType.at(-1)).toMatchObject({
      code: 'H1',
      description: 'Mid year',
      isActive: false,
    });
    await types.update(ORG, ht.id, { name: 'HY' } as never, admin);
    expect(await types.delete(ORG, ht.id, admin)).toEqual({ deleted: true });
    expect(audit.log.mock.calls.map((c) => c[2].action)).toEqual([
      'create',
      'update',
      'update',
      'delete',
    ]);
    await expect(types.update(ORG, 'nope', {} as never, admin)).rejects.toThrow(
      'Exam type not found',
    );
    expect(() => types.create(ORG, { name: 'x', code: 'x' } as never, mainAdmin)).toThrow(
      ForbiddenException,
    );
  });

  it('refuses to delete a type exams use', async () => {
    const { types } = await withExam();
    await expect(setup().types.delete(ORG, 'wt', admin)).resolves.toEqual({ deleted: true });
    await expect(types.delete(ORG, 'wt', admin)).rejects.toThrow('1 exam(s) use "Weekly test"');
  });
});

describe('GradingSchemesService', () => {
  const bands = [
    { grade: ' A ', minPercentage: 60, gradePoint: 10, remark: ' Good ' },
    { grade: 'B', minPercentage: 0 },
  ];

  it('lists the default first, and adds a scheme (default only when asked or the first)', async () => {
    const { db, schemes } = setup();
    const icse = await schemes.create(ORG, { name: ' ICSE ', bands } as never, admin);
    expect(icse).toMatchObject({
      name: 'ICSE',
      isDefault: false,
      examCount: 0,
      bands: [
        { grade: 'A', remark: 'Good' },
        { grade: 'B', gradePoint: null },
      ],
    });
    await schemes.create(ORG, { name: 'State', bands, isDefault: true } as never, admin);
    expect(db.rows.gradingScheme.map((s) => [s.name, s.isDefault])).toEqual([
      ['CBSE', false],
      ['ICSE', false],
      ['State', true],
    ]);
    expect((await schemes.list(ORG, admin)).map((s) => s.name)).toEqual(['State', 'CBSE', 'ICSE']);
    expect(await schemes.list(ORG, staff([]))).toEqual([]);
    expect(() =>
      schemes.create(
        ORG,
        { name: 'x', bands: [{ grade: 'A', minPercentage: 10 }] } as never,
        admin,
      ),
    ).toThrow('must start at 0 %');
  });

  it('makes the first scheme the default', async () => {
    const { db, schemes } = setup();
    db.rows.gradingScheme = [];
    expect(await schemes.create(ORG, { name: 'First', bands } as never, admin)).toMatchObject({
      isDefault: true,
    });
  });

  it('changes bands and the default, and deletes an unused scheme', async () => {
    const { db, schemes } = setup();
    const icse = await schemes.create(ORG, { name: 'ICSE', bands } as never, admin);
    const changed = await schemes.update(
      ORG,
      icse.id,
      { name: 'ICSE 2', isDefault: true, bands: [{ grade: 'P', minPercentage: 0 }] } as never,
      admin,
    );
    expect(changed).toMatchObject({ name: 'ICSE 2', isDefault: true, bands: [{ grade: 'P' }] });
    expect(db.rows.gradingScheme[0].isDefault).toBe(false);
    await schemes.update(ORG, icse.id, { name: 'ICSE 3' } as never, admin);
    expect(await schemes.delete(ORG, icse.id, admin)).toEqual({ deleted: true });
    await expect(schemes.update(ORG, 'nope', {} as never, admin)).rejects.toThrow(
      'Grading scheme not found',
    );
  });

  it('refuses to delete a scheme an exam uses', async () => {
    const { schemes } = await withExam({ gradingSchemeId: 'cbse' });
    await expect(schemes.delete(ORG, 'cbse', admin)).rejects.toThrow('1 exam(s) use this scheme');
  });
});

describe('ExamsService: creating and changing exams', () => {
  it('creates an exam for a class at every branch, with its subjects', async () => {
    const { db, audit, examId, exams } = await withExam();
    expect(db.rows.exam[0]).toMatchObject({
      id: examId,
      name: 'Unit test 1',
      branchId: null,
      status: 'OPEN',
      gradingSchemeId: null,
    });
    expect(db.rows.examSubject.map((s) => [s.subjectId, s.portion, s.sortOrder])).toEqual([
      [MATHS, 'Ch 1-4', 0],
      [SCIENCE, null, 1],
    ]);
    expect(audit.log.mock.calls[0][2]).toMatchObject({
      action: 'create',
      details: { appliesTo: 'Class 1', subjects: 2 },
    });
    // A branch admin can't create an exam for every branch, but can for their branch.
    await expect(exams.create(ORG, newExam(), mainAdmin)).rejects.toThrow(ForbiddenException);
    expect(await exams.create(ORG, newExam({ branchId: BRANCH }), mainAdmin)).toMatchObject({
      sections: 2,
    });
    // One section belongs to its branch.
    expect(await exams.create(ORG, newExam({ classId: SECTION_A }), mainAdmin)).toMatchObject({
      sections: 1,
    });
  });

  it('refuses a wrong place, type, year, dates, subjects, chapters or scheme', async () => {
    const { world, exams } = setup();
    const refuse = (extra: Record<string, unknown>, message: string) =>
      expect(exams.create(ORG, newExam(extra), admin)).rejects.toThrow(message);
    await refuse({ classId: 'nope' }, 'That part of the structure was not found');
    await refuse(
      { classId: SECTION_A, branchId: OTHER_BRANCH },
      'That section belongs to another branch',
    );
    await refuse({ examTypeId: 'nope' }, 'Exam type not found');
    await refuse({ examTypeId: 'off' }, 'The exam type "Old type" is switched off');
    await refuse({ academicYearId: 'nope' }, 'Academic year not found');
    await refuse(
      { startsOn: '2026-09-12', endsOn: '2026-09-10' },
      'The exam ends before it starts',
    );
    await refuse(
      { startsOn: '2027-05-01', endsOn: '2027-05-02' },
      'The exam dates must be inside 2026-27',
    );
    await refuse({ subjects: [subjects[0], subjects[0]] }, 'A subject appears twice');
    await refuse(
      { subjects: [{ subjectId: 'nope', maxMarks: 10, passMarks: 5 }] },
      'A subject was not found',
    );
    await refuse(
      { subjects: [{ ...subjects[0], passMarks: 101 }] },
      'pass marks are above the maximum',
    );
    await refuse(
      { subjects: [{ ...subjects[0], examDate: '2026-09-20' }] },
      'the date 2026-09-20 is outside the exam',
    );
    await refuse(
      { subjects: [{ ...subjects[0], chapterIds: ['nope'] }] },
      "a chapter is not in this subject's syllabus",
    );
    await refuse({ gradingSchemeId: 'nope' }, 'Grading scheme not found');
    world.subjects[1].isActive = false;
    await refuse({}, 'Switched-off subject: Science');
    world.years[0].status = 'CLOSED';
    await refuse({}, 'The academic year 2026-27 is closed');
  });

  it('refuses a part without active sections there, and a closed branch', async () => {
    const { world, exams } = setup();
    await expect(
      exams.create(ORG, newExam({ classId: 'x', branchId: undefined }), admin),
    ).rejects.toThrow();
    world.classes.filter((c) => c.branchId === OTHER_BRANCH).forEach((c) => (c.isActive = false));
    await expect(exams.create(ORG, newExam({ branchId: OTHER_BRANCH }), admin)).rejects.toThrow(
      'There are no active sections under Class 1 at this branch',
    );
    world.branches[1].status = 'INACTIVE';
    await expect(exams.create(ORG, newExam({ branchId: OTHER_BRANCH }), admin)).rejects.toThrow(
      'inactive',
    );
  });

  it('ticks chapters of the syllabus, and keeps a switched-off one already ticked', async () => {
    const { world, db, exams } = setup();
    world.chapters.push(
      {
        id: 'ch1',
        organizationId: ORG,
        subjectId: MATHS,
        name: 'Sets',
        sortOrder: 0,
        isActive: true,
      },
      {
        id: 'ch2',
        organizationId: ORG,
        subjectId: SCIENCE,
        name: 'Cells',
        sortOrder: 0,
        isActive: true,
      },
    );
    const { id } = await exams.create(
      ORG,
      newExam({ subjects: [{ ...subjects[0], chapterIds: ['ch1'] }, subjects[1]] }),
      admin,
    );
    expect(db.rows.examSubject[0].chapterIds).toEqual(['ch1']);
    world.chapters[0].isActive = false;
    await expect(
      exams.create(ORG, newExam({ subjects: [{ ...subjects[0], chapterIds: ['ch1'] }] }), admin),
    ).rejects.toThrow('The chapter "Sets" is switched off');
    await exams.update(
      ORG,
      id,
      { subjects: [{ ...subjects[0], chapterIds: ['ch1'] }, subjects[1]] } as never,
      admin,
    );
    await expect(
      exams.update(
        ORG,
        id,
        { subjects: [{ ...subjects[0], chapterIds: ['ch2'] }, subjects[1]] } as never,
        admin,
      ),
    ).rejects.toThrow("a chapter is not in this subject's syllabus");
  });

  it('edits an exam: name, type, scheme, dates and subjects', async () => {
    const { db, examId, exams } = await withExam();
    db.rows.examType.push({
      id: 'q',
      organizationId: ORG,
      name: 'Quarterly',
      code: 'Q',
      isActive: true,
    });
    await exams.update(
      ORG,
      examId,
      {
        name: ' UT 1 ',
        examTypeId: 'q',
        gradingSchemeId: 'cbse',
        startsOn: '2026-09-09',
        subjects: [
          { subjectId: SCIENCE, maxMarks: 40, passMarks: 14 },
          { subjectId: MATHS, maxMarks: 80, passMarks: 28 },
        ],
      } as never,
      admin,
    );
    expect(db.rows.exam[0]).toMatchObject({
      name: 'UT 1',
      examTypeId: 'q',
      gradingSchemeId: 'cbse',
    });
    expect(db.rows.examSubject.map((s) => [s.subjectId, s.maxMarks, s.sortOrder])).toEqual([
      [MATHS, 80, 1],
      [SCIENCE, 40, 0],
    ]);
    // A subject removed, then added again.
    await exams.update(ORG, examId, { subjects: [subjects[0]] } as never, admin);
    await exams.update(ORG, examId, { subjects } as never, admin);
    expect(db.rows.examSubject).toHaveLength(2);
  });

  it("refuses new dates that leave a subject's date outside, and a locked exam", async () => {
    const { examId, exams } = await withExam();
    await expect(
      exams.update(ORG, examId, { startsOn: '2026-09-11' } as never, admin),
    ).rejects.toThrow("A subject's date (2026-09-10) is outside the new exam dates");
    await exams.update(ORG, examId, { endsOn: '2026-09-20' } as never, admin);
    await exams.setStatus(ORG, examId, 'LOCKED', admin);
    await expect(exams.update(ORG, examId, { name: 'x' } as never, admin)).rejects.toThrow(
      'The exam is locked',
    );
  });

  it('keeps subjects with marks, and maximums not below a mark', async () => {
    const { db, examId, exams, marks } = await withExam();
    await marks.save(
      ORG,
      examId,
      {
        sectionId: SECTION_A,
        entries: [{ studentId: 'ravi', subjectId: MATHS, status: 'PRESENT', marks: 90 }],
      } as never,
      admin,
    );
    await expect(
      exams.update(ORG, examId, { subjects: [subjects[1]] } as never, admin),
    ).rejects.toThrow("A subject with marks entered can't be removed");
    await expect(
      exams.update(
        ORG,
        examId,
        { subjects: [{ ...subjects[0], maxMarks: 80, passMarks: 30 }, subjects[1]] } as never,
        admin,
      ),
    ).rejects.toThrow("A mark of 90 is already entered: the maximum can't be 80");
    await expect(exams.delete(ORG, examId, admin)).rejects.toThrow(
      '1 mark(s) are entered for this exam',
    );
    db.rows.examMark = [];
    expect(await exams.delete(ORG, examId, admin)).toEqual({ deleted: true });
  });

  it('locks and unlocks, once each', async () => {
    const { audit, examId, exams } = await withExam();
    expect(await exams.setStatus(ORG, examId, 'LOCKED', admin)).toEqual({
      id: examId,
      status: 'LOCKED',
    });
    await exams.setStatus(ORG, examId, 'LOCKED', admin);
    await exams.setStatus(ORG, examId, 'OPEN', admin);
    expect(audit.log.mock.calls.slice(1).map((c) => c[2].action)).toEqual(['lock', 'unlock']);
    await expect(exams.setStatus(ORG, examId, 'LOCKED', mainAdmin)).rejects.toThrow(
      ForbiddenException,
    );
  });
});

describe('ExamsService: reading exams', () => {
  it('lists the exams the user may see, with a branch filter', async () => {
    const { exams } = await withExam();
    await exams.create(ORG, newExam({ name: 'North test', branchId: OTHER_BRANCH }), admin);
    const all = await exams.list(ORG, {} as never, admin);
    expect(all.map((e) => [e.name, e.branch?.name ?? null])).toEqual([
      ['North test', 'North'],
      ['Unit test 1', null],
    ]);
    expect(all[1]).toMatchObject({
      appliesTo: { label: 'Class 1' },
      academicYear: { name: '2026-27' },
      subjectCount: 2,
      marksEntered: 0,
      examType: { code: 'WT' },
    });
    expect((await exams.list(ORG, {} as never, mainAdmin)).map((e) => e.name)).toEqual([
      'Unit test 1',
    ]);
    expect(
      (await exams.list(ORG, { branchId: BRANCH } as never, admin)).map((e) => e.name),
    ).toEqual(['Unit test 1']);
    expect(await exams.list(ORG, {} as never, staff([]))).toEqual([]);
  });

  it("shows an exam's sections with their students, subjects and marks", async () => {
    const { examId, exams, marks } = await withExam();
    await marks.save(
      ORG,
      examId,
      {
        sectionId: SECTION_A,
        entries: [{ studentId: 'ravi', subjectId: MATHS, status: 'PRESENT', marks: 50 }],
      } as never,
      admin,
    );
    const exam = await exams.get(ORG, examId, mainAdmin);
    expect(exam).toMatchObject({
      name: 'Unit test 1',
      branch: null,
      gradingScheme: { id: 'cbse', own: false },
      uploadCount: 0,
    });
    expect(exam.subjects.map((s) => [s.code, s.examDate, s.portion])).toEqual([
      ['MAT', '2026-09-10', 'Ch 1-4'],
      ['SCI', null, null],
    ]);
    expect(
      exam.sections.map((s) => [
        s.label,
        s.branchName,
        s.students,
        s.marksExpected,
        s.marksEntered,
        s.canEnter,
      ]),
    ).toEqual([
      ['Class 1 › A', 'Main', 2, 4, 1, true],
      ['Class 1 › B', 'Main', 1, 2, 0, true],
      ['Class 1 › N1', 'North', 1, 2, 0, false],
    ]);
    await expect(exams.get(ORG, 'nope', admin)).rejects.toThrow('Exam not found');
  });

  it("hides a branch's exam from another branch", async () => {
    const { exams } = setup();
    const { id } = await exams.create(ORG, newExam({ branchId: BRANCH }), admin);
    expect((await exams.get(ORG, id, admin)).branch).toEqual({ id: BRANCH, name: 'Main' });
    await expect(exams.get(ORG, id, northAdmin)).rejects.toThrow(NotFoundException);
  });

  it('offers the subjects of the chosen part, and the others separately', async () => {
    const { world, exams } = setup();
    world.subjects.push({
      id: 'eng',
      organizationId: ORG,
      name: 'English',
      code: 'ENG',
      isActive: true,
    });
    world.chapters.push({
      id: 'ch1',
      organizationId: ORG,
      subjectId: MATHS,
      name: 'Sets',
      sortOrder: 0,
      isActive: true,
    });
    const options = await exams.subjectOptions(
      ORG,
      { classId: CLASS_1, branchId: BRANCH } as never,
      admin,
    );
    expect(options).toMatchObject({
      appliesTo: { label: 'Class 1' },
      sections: 2,
      sectionsWithoutSubjects: 0,
    });
    expect(options.subjects).toEqual([
      {
        id: MATHS,
        code: 'MAT',
        name: 'Mathematics',
        chapters: [{ id: 'ch1', name: 'Sets' }],
        sections: 2,
        attachedTo: ['Class 1'],
      },
      {
        id: SCIENCE,
        code: 'SCI',
        name: 'Science',
        chapters: [],
        sections: 2,
        attachedTo: ['Class 1'],
      },
    ]);
    expect(options.otherSubjects.map((s) => s.code)).toEqual(['ENG']);
    world.classSubjects.length = 0;
    expect(
      (await exams.subjectOptions(ORG, { classId: SECTION_A } as never, mainAdmin))
        .sectionsWithoutSubjects,
    ).toBe(1);
    await expect(exams.subjectOptions(ORG, { classId: 'nope' } as never, admin)).rejects.toThrow(
      'was not found',
    );
  });
});

describe('MarksService: entering marks', () => {
  it("shows a section's grid in roll order", async () => {
    const { examId, marks } = await withExam();
    await marks.save(
      ORG,
      examId,
      {
        sectionId: SECTION_A,
        entries: [{ studentId: 'sita', subjectId: SCIENCE, status: 'ABSENT' }],
      } as never,
      admin,
    );
    const grid = await marks.grid(ORG, examId, SECTION_A, mainAdmin);
    expect(grid).toMatchObject({ section: { label: 'Class 1 › A' }, canEnter: true });
    expect(grid.students.map((s) => [s.fullName, s.marks])).toEqual([
      ['Ravi', {}],
      ['Sita', { [SCIENCE]: { status: 'ABSENT', marks: null } }],
    ]);
    await expect(marks.grid(ORG, examId, OTHER_SECTION, mainAdmin)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(marks.grid(ORG, examId, 'nope', admin)).rejects.toThrow(
      'That section is not part of this exam',
    );
  });

  it('saves new and changed marks, leaves unchanged ones, and clears', async () => {
    const { db, audit, examId, marks } = await withExam();
    const save = (entries: object[]) =>
      marks.save(ORG, examId, { sectionId: SECTION_A, entries } as never, mainAdmin);
    expect(
      await save([
        { studentId: 'ravi', subjectId: MATHS, status: 'PRESENT', marks: 70 },
        { studentId: 'sita', subjectId: MATHS, status: 'EXEMPT' },
      ]),
    ).toEqual({ saved: 2, cleared: 0 });
    expect(
      await save([
        { studentId: 'ravi', subjectId: MATHS, status: 'PRESENT', marks: 70 },
        { studentId: 'sita', subjectId: MATHS, status: 'PRESENT', marks: 40 },
      ]),
    ).toEqual({ saved: 1, cleared: 0 });
    expect(
      await save([
        { studentId: 'ravi', subjectId: MATHS, status: 'CLEAR' },
        { studentId: 'ravi', subjectId: SCIENCE, status: 'CLEAR' },
      ]),
    ).toEqual({ saved: 0, cleared: 1 });
    expect(db.rows.examMark.map((m) => [m.studentId, m.status, m.marks])).toEqual([
      ['sita', 'PRESENT', 40],
    ]);
    expect(audit.log.mock.calls.at(-1)![2]).toMatchObject({
      action: 'enter marks',
      branchId: BRANCH,
      details: { cleared: 1 },
    });
  });

  it('refuses the whole save when anything is wrong', async () => {
    const { world, examId, marks } = await withExam();
    const save = (entries: object[], sectionId = SECTION_A) =>
      marks.save(ORG, examId, { sectionId, entries } as never, admin);
    await expect(save([{ studentId: 'anil', subjectId: MATHS, status: 'ABSENT' }])).rejects.toThrow(
      'A student is not in this section',
    );
    await expect(
      save([{ studentId: 'ravi', subjectId: 'nope', status: 'ABSENT' }]),
    ).rejects.toThrow('A subject is not part of this exam');
    await expect(
      save([{ studentId: 'ravi', subjectId: MATHS, status: 'PRESENT' }]),
    ).rejects.toThrow('Ravi, MAT: marks are missing');
    await expect(
      save([{ studentId: 'ravi', subjectId: SCIENCE, status: 'PRESENT', marks: 51 }]),
    ).rejects.toThrow('51 is above the maximum of 50');
    // Section A only has Mathematics once its subjects change: Science is no longer its subject.
    world.classSubjects.splice(
      0,
      2,
      { classId: SECTION_A, subjectId: MATHS },
      { classId: SECTION_B, subjectId: SCIENCE },
    );
    await expect(
      save([{ studentId: 'ravi', subjectId: SCIENCE, status: 'ABSENT' }]),
    ).rejects.toThrow('SCI is not a subject of Class 1 › A');
    await expect(
      marks.save(ORG, examId, { sectionId: SECTION_A, entries: [] } as never, northAdmin),
    ).rejects.toThrow(ForbiddenException);
  });

  it('takes no marks in a locked exam', async () => {
    const { examId, exams, marks } = await withExam();
    await exams.setStatus(ORG, examId, 'LOCKED', admin);
    await expect(
      marks.save(ORG, examId, { sectionId: SECTION_A, entries: [] } as never, admin),
    ).rejects.toThrow('The exam is locked');
    expect((await marks.grid(ORG, examId, SECTION_A, admin)).canEnter).toBe(false);
  });
});

describe('MarksService: uploading marks', () => {
  const upload = (
    env: Awaited<ReturnType<typeof withExam>>,
    rows: Record<string, unknown>[],
    extra: object = {},
    actor = admin,
  ) => env.marks.upload(ORG, env.examId, { rows, fileName: 'ut1.csv', ...extra } as never, actor);

  it('saves the valid rows, records the upload, and explains the rows left out', async () => {
    const env = await withExam();
    const result = await upload(env, [
      { 'Admission No': 'a1', MAT: '78', SCI: 'ab', Name: 'Ravi', Remarks: 'x' },
      { 'Admission No': 'A2', MAT: '101', SCI: 'EX' },
      { 'Admission No': 'A1', MAT: '5' },
      { 'Admission No': '', MAT: '5' },
      { 'Admission No': 'Z9', MAT: '5' },
      { 'Admission No': 'B1', MAT: '', SCI: '-' },
      { 'Admission No': 'N1', MAT: 'abc' },
      { 'Admission No': 201602, MAT: 5 },
    ]);
    expect(result).toMatchObject({
      totalRows: 8,
      readyRows: 1,
      marksToSave: 2,
      saved: 2,
      subjects: ['MAT', 'SCI'],
      unknownColumns: ['Remarks'],
      upload: { code: 'MKS-0001' },
    });
    expect(result.excluded.map((e) => [e.row, e.reasons[0]])).toEqual([
      [3, 'MAT 101 is above the maximum of 100'],
      [4, 'this admission number is already in an earlier row'],
      [5, 'admission number is empty'],
      [6, 'no student with admission number Z9'],
      [7, 'no marks in this row'],
      [8, 'MAT "abc" is not a mark (a number, AB for absent or EX for exempt)'],
      [9, 'no student with admission number 201602'],
    ]);
    expect(env.db.rows.examMark.map((m) => [m.studentId, m.status, m.marks])).toEqual([
      ['ravi', 'PRESENT', 78],
      ['ravi', 'ABSENT', null],
    ]);
    expect(env.audit.log.mock.calls.at(-1)![2]).toMatchObject({
      action: 'upload marks',
      details: { upload: 'MKS-0001', marks: 2 },
    });
  });

  it('checks a file without saving, and refuses students out of reach', async () => {
    const env = await withExam();
    const north = staff(['evaluation.exam.view', 'evaluation.marks.import'], {
      branchId: OTHER_BRANCH,
    });
    const result = await upload(
      env,
      [
        { admno: 'A1', MAT: '50' },
        { admno: 'N1', MAT: '50' },
      ],
      { dryRun: true },
      north,
    );
    expect(result).toMatchObject({ saved: 0, upload: null, readyRows: 1, marksToSave: 1 });
    expect(result.excluded.map((e) => e.reasons[0])).toEqual([
      "your roles don't allow uploading marks at this student's branch",
    ]);
    expect(env.db.rows.examMark ?? []).toEqual([]);
  });

  it("refuses a student who isn't in the exam", async () => {
    const env = await withExam({ branchId: BRANCH });
    const result = await upload(env, [{ admno: 'N1', MAT: '50' }], { dryRun: true });
    expect(result.excluded[0].reasons).toEqual([
      'this student is not in this exam (not placed in its sections during the exam)',
    ]);
  });

  it("refuses a subject the student's section doesn't have, and files without the needed columns", async () => {
    const env = await withExam();
    env.world.classSubjects.splice(
      0,
      2,
      { classId: SECTION_A, subjectId: MATHS },
      { classId: SECTION_B, subjectId: SCIENCE },
    );
    const result = await upload(env, [{ admissionNo: 'A1', SCI: '20' }], { dryRun: true });
    expect(result.excluded[0].reasons).toEqual(["SCI is not a subject of this student's section"]);
    await expect(upload(env, [{ MAT: '5' }])).rejects.toThrow(
      'The file needs an admissionNo column',
    );
    await expect(upload(env, [{ admissionNo: 'A1', English: '5' }])).rejects.toThrow(
      'No column matches a subject of this exam (expected MAT, SCI)',
    );
  });

  it('numbers uploads, lists them with names, and shows one', async () => {
    const env = await withExam();
    await upload(env, [{ admissionNo: 'A1', MAT: '10' }]);
    const second = await upload(env, [
      { admissionNo: 'A2', MAT: '10' },
      { admissionNo: 'X', MAT: '1' },
    ]);
    expect(second.upload!.code).toBe('MKS-0002');
    // Newest first; both were made in the same millisecond here, so the first is made older.
    env.db.rows.marksUpload[0].createdAt = new Date('2026-09-01T00:00:00Z');
    const list = await env.marks.listUploads(ORG, env.examId, admin);
    expect(list.map((u) => [u.code, u.uploadedByName])).toEqual([
      ['MKS-0002', 'Asha Rao'],
      ['MKS-0001', 'Asha Rao'],
    ]);
    expect(list[0]).not.toHaveProperty('excludedRows');
    const one = await env.marks.getUpload(ORG, second.upload!.id, admin);
    expect(one).toMatchObject({
      code: 'MKS-0002',
      exam: { name: 'Unit test 1' },
      excludedCount: 1,
    });
    await expect(
      env.marks.getUpload(ORG, second.upload!.id, staff(['evaluation.exam.view'])),
    ).rejects.toThrow('Upload not found');
    await expect(env.marks.getUpload(ORG, 'nope', admin)).rejects.toThrow('Upload not found');
  });
});

describe('MarksService: results', () => {
  async function marked() {
    const env = await withExam({ gradingSchemeId: 'cbse' });
    const save = (sectionId: string, entries: object[]) =>
      env.marks.save(ORG, env.examId, { sectionId, entries } as never, admin);
    await save(SECTION_A, [
      { studentId: 'ravi', subjectId: MATHS, status: 'PRESENT', marks: 90 },
      { studentId: 'ravi', subjectId: SCIENCE, status: 'PRESENT', marks: 45 },
      { studentId: 'sita', subjectId: MATHS, status: 'PRESENT', marks: 20 },
      { studentId: 'sita', subjectId: SCIENCE, status: 'PRESENT', marks: 40 },
    ]);
    await save(SECTION_B, [
      { studentId: 'anil', subjectId: MATHS, status: 'PRESENT', marks: 90 },
      { studentId: 'anil', subjectId: SCIENCE, status: 'PRESENT', marks: 45 },
    ]);
    return env;
  }

  it('gives totals, results, grades and ranks with ties, in rank order', async () => {
    const env = await marked();
    const results = await env.marks.results(ORG, env.examId, {}, admin);
    expect(
      results.students.map((s) => [
        s.fullName,
        s.total,
        s.maxTotal,
        s.percentage,
        s.result,
        s.grade,
        s.examRank,
        s.sectionRank,
      ]),
    ).toEqual([
      ['Anil', 135, 150, 90, 'PASS', 'A', 1, 1],
      ['Ravi', 135, 150, 90, 'PASS', 'A', 1, 1],
      ['Sita', 60, 150, 40, 'FAIL', 'B', 3, 2],
      ['Gita', 0, 150, 0, 'INCOMPLETE', null, null, null],
    ]);
    expect(results.students[1]).toMatchObject({
      subjectGrades: { [MATHS]: 'A', [SCIENCE]: 'A' },
      gpa: 10,
    });
    expect(results.summary).toEqual({
      students: 4,
      passed: 2,
      failed: 1,
      incomplete: 1,
      complete: 0,
      averagePercentage: 73.33,
    });
    expect(results.gradingScheme).toMatchObject({ name: 'CBSE' });
  });

  it('shows only the sections the user may see, or one section', async () => {
    const env = await marked();
    expect((await env.marks.results(ORG, env.examId, {}, mainAdmin)).students).toHaveLength(3);
    expect(
      (await env.marks.results(ORG, env.examId, { sectionId: SECTION_B }, admin)).students.map(
        (s) => s.fullName,
      ),
    ).toEqual(['Anil']);
    await expect(
      env.marks.results(ORG, env.examId, { sectionId: OTHER_SECTION }, mainAdmin),
    ).rejects.toThrow(ForbiddenException);
  });

  it('gives one page of the students, or those a search finds, with the figures of everyone', async () => {
    const env = await marked();
    const all = await env.marks.results(ORG, env.examId, {}, mainAdmin);
    const page = await env.marks.results(ORG, env.examId, { page: 2, pageSize: 2 }, mainAdmin);
    expect(page.students).toEqual(all.students.slice(2));
    expect(page).toMatchObject({ total: 3, summary: all.summary, classFigures: all.classFigures });
    const { fullName, admissionNo } = all.students[1];
    for (const search of [fullName.toUpperCase(), ` ${admissionNo} `]) {
      const found = await env.marks.results(ORG, env.examId, { search, page: 1 }, mainAdmin);
      expect(found.students).toEqual([all.students[1]]);
      expect(found).toMatchObject({ total: 1, summary: all.summary });
    }
    // One section is shown; the list to choose from keeps the others the user may see.
    const one = await env.marks.results(ORG, env.examId, { sectionId: SECTION_B }, mainAdmin);
    expect(one.sections.map((s) => s.id)).toEqual([SECTION_B]);
    expect(one.visibleSections).toEqual(all.sections);
  });
});

// The refusals above are BadRequestExceptions; the import keeps the type for readers.

// --- Intermediate (+2) exams, ADR-0041 ------------------------------------------------------------

describe('Intermediate exams: patterns, negative marks, no pass marks, subject ranks', () => {
  /** A MAINS type: Maths and Science out of 100, no pass marks, negative marking. */
  async function mains() {
    const env = setup();
    const type = await env.types.create(
      ORG,
      {
        name: 'JEE Main',
        code: 'mains',
        negativeMarks: true,
        subjects: [
          { subjectId: SCIENCE, maxMarks: 100 },
          { subjectId: MATHS, maxMarks: 100, passMarks: null },
        ],
      } as never,
      admin,
    );
    const { id } = await env.exams.create(
      ORG,
      newExam({ examTypeId: type.id, name: 'Mains 1', subjects: undefined }),
      admin,
    );
    return { ...env, typeId: type.id, examId: id };
  }

  it('keeps a pattern on the exam type and lists it with the subject names', async () => {
    const env = await mains();
    const listed = (await env.types.list(ORG, admin)).find((t) => t.code === 'MAINS')!;
    expect(listed).toMatchObject({
      negativeMarks: true,
      subjects: [
        { subjectId: SCIENCE, code: 'SCI', name: 'Science', maxMarks: 100, passMarks: null },
        { subjectId: MATHS, code: 'MAT', maxMarks: 100, passMarks: null },
      ],
    });
    // Replacing the pattern; an empty list clears it.
    await env.types.update(ORG, env.typeId, { subjects: [] } as never, admin);
    expect(env.db.rows.examTypeSubject).toHaveLength(0);
    await expect(
      env.types.update(
        ORG,
        env.typeId,
        { subjects: [{ subjectId: MATHS, maxMarks: 50, passMarks: 60 }] } as never,
        admin,
      ),
    ).rejects.toThrow('Mathematics: pass marks are above the maximum marks');
    await expect(
      env.types.update(
        ORG,
        env.typeId,
        {
          subjects: [
            { subjectId: MATHS, maxMarks: 50 },
            { subjectId: MATHS, maxMarks: 50 },
          ],
        } as never,
        admin,
      ),
    ).rejects.toThrow('A subject appears twice');
  });

  it('creates an exam from the pattern, copying negative marks', async () => {
    const env = await mains();
    const exam = await env.exams.get(ORG, env.examId, admin);
    expect(exam.negativeMarks).toBe(true);
    expect(exam.subjects.map((s) => [s.code, s.maxMarks, s.passMarks])).toEqual([
      ['SCI', 100, null],
      ['MAT', 100, null],
    ]);
    // A type without a pattern needs the subjects.
    await expect(
      env.exams.create(ORG, newExam({ name: 'x', subjects: undefined }), admin),
    ).rejects.toThrow('Choose the subjects: the exam type "Weekly test" has no subjects');
  });

  it('uploads an old +2 mark sheet with negative marks and its extra columns', async () => {
    const env = await mains();
    const result = await env.marks.upload(
      ORG,
      env.examId,
      {
        rows: [
          {
            ADM_No: 'A1',
            branch_code: 'MAIN',
            stream_sec: 'MPC-A',
            'Mathematics Marks': '-4',
            'Mathematics Out Of': '100',
            'Mathematics Rank': '3',
            SCI: '72',
            total: '68',
            out_of: '200',
            total_rank: '2',
            percent: '34',
          },
          { ADM_No: 'A2', 'Mathematics Marks': '-101', SCI: 'A' },
          { ADM_No: 'B1', 'Mathematics Marks': '60', SCI: '30' },
        ],
      } as never,
      admin,
    );
    expect(result).toMatchObject({ readyRows: 2, saved: 4, unknownColumns: [] });
    expect(result.excluded.map((e) => e.reasons)).toEqual([
      ['MAT -101 is below the lowest possible mark of -100'],
    ]);

    const results = await env.marks.results(ORG, env.examId, {}, admin);
    expect(
      results.students.map((s) => [
        s.admissionNo,
        s.total,
        s.result,
        s.examRank,
        s.subjectRanks[MATHS],
        s.subjectRanks[SCIENCE],
      ]),
    ).toEqual([
      ['B1', 90, 'COMPLETE', 1, 1, 2],
      ['A1', 68, 'COMPLETE', 2, 2, 1],
      ['N1', 0, 'INCOMPLETE', null, undefined, undefined],
      ['A2', 0, 'INCOMPLETE', null, undefined, undefined],
    ]);
    expect(results.summary).toMatchObject({ passed: 0, failed: 0, complete: 2 });
  });

  it('takes a negative mark by hand only when the exam allows it', async () => {
    const env = await mains();
    const save = (examId: string, marks: number) =>
      env.marks.save(
        ORG,
        examId,
        {
          sectionId: SECTION_A,
          entries: [{ studentId: 'ravi', subjectId: MATHS, status: 'PRESENT', marks }],
        } as never,
        admin,
      );
    await expect(save(env.examId, -3)).resolves.toMatchObject({ saved: 1 });
    // Negative marks can't be switched off while one is entered.
    await expect(
      env.exams.update(ORG, env.examId, { negativeMarks: false } as never, admin),
    ).rejects.toThrow("1 mark(s) below zero are entered: negative marks can't be switched off");
    // An ordinary exam refuses them.
    const { id } = await env.exams.create(ORG, newExam({ name: 'Weekly 2' }), admin);
    await expect(save(id, -3)).rejects.toThrow(
      'Ravi, MAT: -3 is below zero (this exam has no negative marks)',
    );
  });

  it("keeps another organization's patterns apart", async () => {
    const env = await mains();
    expect(await env.types.list(OTHER_ORG, admin)).toEqual([]);
  });
});
