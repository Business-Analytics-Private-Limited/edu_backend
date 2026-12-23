/**
 * Unit tests of the Evaluation module, part 2 (ADR-0037) on an in-memory database: exam and year
 * overviews, report card settings and the logo, report cards (one, in bulk, for the portal), the
 * portal's results, the PDF drawing, and the controllers' routes.
 */
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { AttendanceClient } from '@app/common/clients/attendance.client';
import type { FilesClient } from '@app/common/clients/files.client';
import type { IdentityClient } from '@app/common/clients/identity.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import {
  academicWorld,
  CLASS_1,
  klass,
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
  routes,
  staff,
} from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { BranchImagesService } from './branch-images.service';
import { EvaluationController } from './evaluation.controller';
import { ExamTypesService } from './exam-types.service';
import { ExamsService } from './exams.service';
import { GradingSchemesService } from './grading-schemes.service';
import { InternalEvaluationController } from './internal-evaluation.controller';
import { MarksService } from './marks.service';
import { OverviewService } from './overview.service';
import { reportCardsPdf, type ReportCardData } from './report-card-pdf';
import { RemarksService } from './remarks.service';
import { ReportCardPreviewService } from './report-card-preview.service';
import { ReportCardsService } from './report-cards.service';

const EVALUATION = [
  'evaluation.exam.view',
  'evaluation.exam.create',
  'evaluation.exam.update',
  'evaluation.marks.view',
  'evaluation.marks.enter',
  'evaluation.settings.update',
];
const admin = staff(EVALUATION);
const mainAdmin = staff(EVALUATION, { branchId: BRANCH });
const northAdmin = staff(EVALUATION, { branchId: OTHER_BRANCH });
const nobody = staff([]);

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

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
    rollNo: null,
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
  {
    studentId: 'kiran',
    admissionNo: 'M1',
    fullName: 'Kiran',
    rollNo: '1',
    classId: 'm1',
    branchId: BRANCH,
  },
];

const subjects = [
  { subjectId: MATHS, maxMarks: 100, passMarks: 35 },
  { subjectId: SCIENCE, maxMarks: 50, passMarks: 18 },
];
const newExam = (extra: Record<string, unknown> = {}) =>
  ({
    examTypeId: 'wt',
    academicYearId: YEAR,
    name: 'Unit test 1',
    classId: CLASS_1,
    startsOn: '2026-09-10',
    endsOn: '2026-09-12',
    subjects,
    ...extra,
  }) as never;

function setup(changes: Parameters<typeof academicWorld>[0] = {}) {
  const world = academicWorld(changes);
  const db = memoryDb(
    {
      examType: [{ id: 'wt', organizationId: ORG, name: 'Weekly test', code: 'WT', sortOrder: 1 }],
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
  const identity = fake<IdentityClient>();
  identity.userNames.mockResolvedValue(new Map() as never);
  const files = fake<FilesClient>();
  let saved = 0;
  files.save.mockImplementation(
    async () => ({ id: `file-${++saved}`, originalName: 'logo.png' }) as never,
  );
  files.remove.mockResolvedValue(undefined);
  files.read.mockResolvedValue(PNG);
  const exams = new ExamsService(prisma as never, audit, world.tenant, world.academic, students);
  const marks = new MarksService(
    prisma as never,
    audit,
    world.tenant,
    identity,
    world.academic,
    students,
  );
  const overview = new OverviewService(prisma as never, world.tenant, world.academic, students);
  const attendance = fake<AttendanceClient>();
  attendance.forStudent.mockResolvedValue({ percentage: null, days: [] } as never);
  const images = new BranchImagesService(prisma as never, audit, files, world.academic);
  const cards = new ReportCardsService(
    prisma as never,
    audit,
    files,
    world.tenant,
    world.academic,
    students,
    attendance,
    images,
  );
  return { world, db, prisma, audit, files, exams, marks, overview, cards };
}

/**
 * An exam for Class 1 at every branch with marks:
 *   Ravi  Maths 90, Science 40   (pass, 86.67 %)
 *   Sita  Maths 20, Science AB   (fail)
 *   Anil  Maths 60, Science EX   (pass)
 *   Gita  nothing                (incomplete)
 */
async function withMarks(extra: Record<string, unknown> = {}) {
  const env = setup();
  const { id: examId } = await env.exams.create(ORG, newExam(extra), admin);
  await env.marks.save(
    ORG,
    examId,
    {
      sectionId: SECTION_A,
      entries: [
        { studentId: 'ravi', subjectId: MATHS, status: 'PRESENT', marks: 90 },
        { studentId: 'ravi', subjectId: SCIENCE, status: 'PRESENT', marks: 40 },
        { studentId: 'sita', subjectId: MATHS, status: 'PRESENT', marks: 20 },
        { studentId: 'sita', subjectId: SCIENCE, status: 'ABSENT' },
      ],
    } as never,
    admin,
  );
  await env.marks.save(
    ORG,
    examId,
    {
      sectionId: SECTION_B,
      entries: [
        { studentId: 'anil', subjectId: MATHS, status: 'PRESENT', marks: 60 },
        { studentId: 'anil', subjectId: SCIENCE, status: 'EXEMPT' },
      ],
    } as never,
    admin,
  );
  env.audit.log.mockClear();
  return { ...env, examId };
}

const isPdf = (b: Buffer) => b.subarray(0, 4).toString() === '%PDF';

describe('OverviewService', () => {
  it('breaks an exam down by branch, section, subject, toppers and grades', async () => {
    const { overview, examId } = await withMarks();
    const o = await overview.exam(ORG, examId, admin);
    expect(o.exam).toEqual({ id: examId, name: 'Unit test 1', status: 'OPEN' });
    expect(o.everything).toMatchObject({
      students: 4,
      passed: 2,
      failed: 1,
      incomplete: 1,
      passPercentage: 66.67,
    });
    expect(o.everything.toppers.map((t) => t.fullName)).toEqual(['Ravi', 'Anil', 'Sita']);
    expect(o.everything.toppers[0]).toMatchObject({ admissionNo: 'A1', examRank: 1 });
    expect(o.byBranch.map((b) => [b.label, b.students])).toEqual([
      ['Main', 3],
      ['North', 1],
    ]);
    expect(o.bySection).toHaveLength(3);
    expect(o.byGroup).toEqual([]); // a school class has no group
    const maths = o.subjects.find((s) => s.subjectId === MATHS)!;
    expect(maths).toMatchObject({
      students: 3,
      averagePercentage: 56.67,
      passPercentage: 66.67,
      highest: 90,
    });
    const science = o.subjects.find((s) => s.subjectId === SCIENCE)!;
    // ABSENT counts as 0, EXEMPT is left out.
    expect(science).toMatchObject({
      students: 2,
      averagePercentage: 40,
      passPercentage: 50,
      highest: 40,
    });
    expect(o.weakSubjects.map((s) => s.subjectId)).toEqual([SCIENCE, MATHS]);
    expect(o.gradeSpread).toEqual([
      { grade: 'A', students: 1 },
      { grade: 'B', students: 1 },
      { grade: 'C', students: 1 },
    ]);
  });

  it('shows a branch user only their sections', async () => {
    const { overview, examId } = await withMarks();
    const main = await overview.exam(ORG, examId, mainAdmin);
    expect(main.everything.students).toBe(3);
    expect(main.byBranch.map((b) => b.label)).toEqual(['Main']);
    const north = await overview.exam(ORG, examId, northAdmin);
    expect(north.everything).toMatchObject({
      students: 1,
      passPercentage: null,
      averagePercentage: null,
      highestPercentage: null,
      toppers: [],
    });
    expect(north.subjects.every((s) => s.averagePercentage === null && s.highest === null)).toBe(
      true,
    );
    expect(north.weakSubjects).toEqual([]);
  });

  it('has no grade spread without a scheme', async () => {
    const { overview, db, examId } = await withMarks();
    db.rows.exam.forEach((e) => Object.assign(e, { gradingSchemeId: null }));
    db.rows.gradingScheme = [];
    expect((await overview.exam(ORG, examId, admin)).gradeSpread).toBeNull();
  });

  it('breaks an Intermediate exam down by group (MPC, BiPC ...)', async () => {
    // Year 1 → MPC → English medium → section M1 at the main branch.
    const env = setup({
      type: 'INTERMEDIATE',
      classes: [
        klass({ id: 'y1', name: 'First year', code: 'Y1' }),
        klass({ id: 'mpc', name: 'MPC', code: 'MPC', parentId: 'y1', level: 2 }),
        klass({ id: 'em', name: 'English', code: 'EM', parentId: 'mpc', level: 3 }),
        klass({ id: 'm1', name: 'M1', parentId: 'em', branchId: BRANCH, level: 4 }),
      ],
      classSubjects: [{ classId: 'y1', subjectId: MATHS }],
    });
    const { id } = await env.exams.create(
      ORG,
      newExam({ classId: 'y1', subjects: [subjects[0]] }),
      admin,
    );
    await env.marks.save(
      ORG,
      id,
      {
        sectionId: 'm1',
        entries: [{ studentId: 'kiran', subjectId: MATHS, status: 'PRESENT', marks: 80 }],
      } as never,
      admin,
    );
    const o = await env.overview.exam(ORG, id, admin);
    expect(o.byGroup).toEqual([expect.objectContaining({ id: 'mpc', students: 1, passed: 1 })]);
    expect(o.byGroup[0].label).toContain('MPC');
  });

  it("puts a year's exams side by side, only the ones the user may see", async () => {
    const env = await withMarks();
    await env.exams.create(
      ORG,
      newExam({
        name: 'Main only',
        branchId: BRANCH,
        startsOn: '2026-10-01',
        endsOn: '2026-10-02',
      }),
      admin,
    );
    const all = await env.overview.year(ORG, { academicYearId: YEAR }, admin);
    expect(all.map((e) => e.name)).toEqual(['Unit test 1', 'Main only']);
    expect(all[0]).toMatchObject({
      startsOn: '2026-09-10',
      status: 'OPEN',
      students: 4,
      passed: 2,
      failed: 1,
      incomplete: 1,
      passPercentage: 66.67,
    });
    expect(all[0].examType).toEqual({ name: 'Weekly test', code: 'WT' });
    expect(all[1]).toMatchObject({ students: 3, passed: 0, failed: 0, passPercentage: null });
    const north = await env.overview.year(ORG, { academicYearId: YEAR }, northAdmin);
    expect(north.map((e) => [e.name, e.students])).toEqual([['Unit test 1', 1]]);
  });
});

describe('ReportCardsService settings and logo', () => {
  it('gives the defaults until settings are saved', async () => {
    const { cards } = setup();
    expect(await cards.getSettings(ORG, mainAdmin)).toEqual({
      title: 'Progress report',
      primaryColor: null,
      watermark: true,
      reports: { reportCard: true, internalExams: true, consolidated: true, progressReport: true },
      headerLine: null,
      footerNote: null,
      signatureLabels: ['Class teacher', 'Principal', 'Parent'],
      hasLogo: false,
    });
    await expect(cards.getSettings(ORG, nobody)).rejects.toThrow(NotFoundException);
  });

  it('saves settings with trimmed text and empty lines as none', async () => {
    const { cards, audit } = setup();
    const saved = await cards.updateSettings(
      ORG,
      {
        title: ' Report ',
        headerLine: ' Affiliated ',
        footerNote: '  ',
        signatureLabels: [' Teacher '],
      } as never,
      admin,
    );
    expect(saved).toEqual({
      title: 'Report',
      primaryColor: null,
      watermark: true,
      headerLine: 'Affiliated',
      footerNote: null,
      signatureLabels: ['Teacher'],
      hasLogo: false,
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.anything(),
      admin,
      expect.objectContaining({ action: 'update', entity: 'report_card_settings' }),
    );
    // Only what is sent changes.
    expect(await cards.updateSettings(ORG, { headerLine: '' } as never, admin)).toMatchObject({
      title: 'Report',
      headerLine: null,
      signatureLabels: ['Teacher'],
    });
  });

  it('keeps the defaults for what the first save leaves out', async () => {
    const { cards } = setup();
    expect(await cards.updateSettings(ORG, { footerNote: 'Bye' } as never, admin)).toMatchObject({
      title: 'Progress report',
      footerNote: 'Bye',
    });
  });

  it('lets only an organization-wide user change settings', async () => {
    const { cards, files } = setup();
    expect(() => cards.updateSettings(ORG, { title: 'X' } as never, mainAdmin)).toThrow(
      ForbiddenException,
    );
    await expect(cards.setLogo(ORG, { buffer: PNG } as never, mainAdmin)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(cards.removeLogo(ORG, mainAdmin)).rejects.toThrow(ForbiddenException);
    expect(files.save).not.toHaveBeenCalled();
  });

  it('takes only PNG or JPG logos', async () => {
    const { cards, files } = setup();
    await expect(
      cards.setLogo(ORG, { buffer: Buffer.from('GIF89a') } as never, admin),
    ).rejects.toThrow(BadRequestException);
    expect(files.save).not.toHaveBeenCalled();
    expect(
      await cards.setLogo(ORG, { buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]) } as never, admin),
    ).toEqual({ hasLogo: true });
    // No file at all: the Files service gives the message.
    await cards.setLogo(ORG, undefined, admin);
    expect(files.save).toHaveBeenLastCalledWith(ORG, undefined, admin);
  });

  it('sets a logo, removes the old file after the change, and removes it', async () => {
    const { cards, files, audit, db } = setup();
    expect(await cards.setLogo(ORG, { buffer: PNG } as never, admin)).toEqual({ hasLogo: true });
    expect(files.remove).not.toHaveBeenCalled();
    expect(db.rows.reportCardSettings[0]).toMatchObject({
      logoFileId: 'file-1',
      title: 'Progress report',
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.anything(),
      admin,
      expect.objectContaining({ action: 'set logo', details: { file: 'logo.png' } }),
    );
    await cards.setLogo(ORG, { buffer: PNG } as never, admin);
    expect(files.remove).toHaveBeenCalledWith(['file-1'], admin);
    expect((await cards.getSettings(ORG, admin)).hasLogo).toBe(true);

    expect(await cards.removeLogo(ORG, admin)).toEqual({ hasLogo: false });
    expect(files.remove).toHaveBeenLastCalledWith(['file-2'], admin);
    expect(db.rows.reportCardSettings[0].logoFileId).toBeNull();
    files.remove.mockClear();
    expect(await cards.removeLogo(ORG, admin)).toEqual({ hasLogo: false });
    expect(files.remove).not.toHaveBeenCalled();
  });

  it('removes the new file when saving the setting fails', async () => {
    const { cards, files, db } = setup();
    db.reportCardSettings.upsert.mockRejectedValueOnce(new Error('database down'));
    await expect(cards.setLogo(ORG, { buffer: PNG } as never, admin)).rejects.toThrow(
      'database down',
    );
    expect(files.remove).toHaveBeenCalledWith(['file-1'], admin);
  });

  it('opens the logo for anyone who may see exams', async () => {
    const { cards, files } = setup();
    await expect(cards.logo(ORG, admin)).rejects.toThrow(NotFoundException);
    await cards.setLogo(ORG, { buffer: PNG } as never, admin);
    files.open.mockResolvedValue({ file: { mimeType: 'image/png' } } as never);
    expect(await cards.logo(ORG, northAdmin)).toEqual({ file: { mimeType: 'image/png' } });
    expect(files.open).toHaveBeenCalledWith('file-1', northAdmin);
    await expect(cards.logo(ORG, nobody)).rejects.toThrow(NotFoundException);
  });
});

describe('ReportCardsService cards', () => {
  it("makes one student's card", async () => {
    const { cards, examId } = await withMarks();
    const { pdf, fileName } = await cards.one(ORG, examId, 'ravi', mainAdmin);
    expect(isPdf(pdf)).toBe(true);
    expect(fileName).toBe('Unit test 1 A1 report card.pdf');
    await expect(cards.one(ORG, examId, 'nobody', admin)).rejects.toThrow(NotFoundException);
    await expect(cards.one(ORG, examId, 'ravi', northAdmin)).rejects.toThrow(ForbiddenException);
  });

  it('draws the logo, and leaves out one that cannot be read', async () => {
    const { cards, files, examId } = await withMarks();
    await cards.setLogo(ORG, { buffer: PNG } as never, admin);
    expect(isPdf((await cards.one(ORG, examId, 'ravi', admin)).pdf)).toBe(true);
    expect(files.read).toHaveBeenCalledWith('file-1', null);
    files.read.mockRejectedValueOnce(new Error('gone'));
    expect(isPdf((await cards.one(ORG, examId, 'sita', admin)).pdf)).toBe(true);
  });

  it('makes cards without a grading scheme or year name', async () => {
    const { cards, db, world, examId } = await withMarks();
    db.rows.exam.forEach((e) => Object.assign(e, { gradingSchemeId: null }));
    db.rows.gradingScheme = [];
    jest.mocked(world.academic.academicYear).mockResolvedValue(null);
    expect(isPdf((await cards.one(ORG, examId, 'anil', admin)).pdf)).toBe(true);
  });

  it('prints a section, a branch, or everything the user may see', async () => {
    const { cards, audit, examId } = await withMarks();
    await expect(
      cards.bulk(ORG, examId, { sectionId: '0193c000-0000-7000-8000-00000000ffff' }, admin),
    ).rejects.toThrow(BadRequestException);
    const a = await cards.bulk(ORG, examId, { sectionId: SECTION_A }, admin);
    expect(a.count).toBe(2);
    expect(isPdf(a.pdf)).toBe(true);
    expect(a.fileName).toMatch(/^Unit test 1 .+ report cards\.pdf$/);
    expect(audit.log).toHaveBeenCalledWith(
      expect.anything(),
      admin,
      expect.objectContaining({
        action: 'print report cards',
        details: expect.objectContaining({ cards: 2, sectionId: SECTION_A }),
      }),
    );
    expect((await cards.bulk(ORG, examId, {}, admin)).count).toBe(4);
    expect((await cards.bulk(ORG, examId, {}, admin)).fileName).toBe(
      'Unit test 1 all report cards.pdf',
    );
    expect((await cards.bulk(ORG, examId, {}, mainAdmin)).count).toBe(3);
    expect((await cards.bulk(ORG, examId, { branchId: OTHER_BRANCH }, admin)).count).toBe(1);
    await expect(cards.bulk(ORG, examId, { branchId: OTHER_BRANCH }, mainAdmin)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(cards.bulk(ORG, examId, { sectionId: OTHER_SECTION }, mainAdmin)).rejects.toThrow(
      ForbiddenException,
    );
  });
});

describe('ReportCardsService for the portal', () => {
  it('shows only LOCKED exams', async () => {
    const { cards, exams, examId } = await withMarks();
    await expect(cards.forPortal(ORG, examId, 'ravi')).rejects.toThrow(NotFoundException);
    await expect(cards.portalResult(ORG, examId, 'ravi')).rejects.toThrow(NotFoundException);
    expect(await cards.portalExams(ORG, 'ravi')).toEqual([]);
    await exams.setStatus(ORG, examId, 'LOCKED', admin);
    const { pdf, fileName } = await cards.forPortal(ORG, examId, 'ravi');
    expect(isPdf(pdf)).toBe(true);
    expect(fileName).toBe('Unit test 1 A1 report card.pdf');
    await expect(cards.forPortal(ORG, examId, 'nobody')).rejects.toThrow(NotFoundException);
  });

  it("gives a student's result per subject", async () => {
    const { cards, exams, examId } = await withMarks();
    await exams.setStatus(ORG, examId, 'LOCKED', admin);
    const r = await cards.portalResult(ORG, examId, 'sita');
    expect(r.exam).toEqual({
      id: examId,
      consolidated: false,
      name: 'Unit test 1',
      examType: 'Weekly test',
      startsOn: '2026-09-10',
      endsOn: '2026-09-12',
    });
    expect(r.subjects.map((s) => [s.code, s.status, s.marks])).toEqual([
      [expect.any(String), 'PRESENT', 20],
      [expect.any(String), 'ABSENT', null],
    ]);
    expect(r).toMatchObject({ result: 'FAIL', total: 20, maxTotal: 150 });
    const gita = await cards.portalResult(ORG, examId, 'gita');
    expect(
      gita.subjects.every((s) => s.status === null && s.marks === null && s.grade === null),
    ).toBe(true);
    await expect(cards.portalResult(ORG, examId, 'nobody')).rejects.toThrow(NotFoundException);
  });

  it("lists a student's LOCKED exams, newest first, without the subjects", async () => {
    const env = await withMarks();
    await env.exams.setStatus(ORG, env.examId, 'LOCKED', admin);
    const { id: later } = await env.exams.create(
      ORG,
      newExam({ name: 'Unit test 2', startsOn: '2026-11-02', endsOn: '2026-11-03' }),
      admin,
    );
    await env.marks.save(
      ORG,
      later,
      {
        sectionId: SECTION_A,
        entries: [{ studentId: 'ravi', subjectId: MATHS, status: 'PRESENT', marks: 70 }],
      } as never,
      admin,
    );
    expect((await env.cards.portalExams(ORG, 'ravi')).map((e) => e.exam.name)).toEqual([
      'Unit test 1',
    ]);
    await env.exams.setStatus(ORG, later, 'LOCKED', admin);
    const list = await env.cards.portalExams(ORG, 'ravi');
    expect(list.map((e) => e.exam.name)).toEqual(['Unit test 2', 'Unit test 1']);
    expect(list[0].subjects).toBeUndefined();
    expect(await env.cards.portalExams(ORG, 'gita')).toEqual([]);
  });
});

describe('reportCardsPdf', () => {
  const paper = (extra: Partial<ReportCardData['subjects'][number]>) => ({
    name: 'Maths',
    maxMarks: 100,
    passMarks: 35,
    marks: '',
    grade: null,
    failed: false,
    split: null,
    inExams: [],
    ...extra,
  });
  const card = (extra: Partial<ReportCardData> = {}): ReportCardData => ({
    organizationName: 'Sunrise',
    branchName: 'Main',
    title: 'Progress report',
    headerLine: 'Affiliated',
    footerNote: 'Keep it safe',
    signatureLabels: ['Teacher', 'Principal'],
    logo: null,
    primaryColor: null,
    watermark: true,
    signature: null,
    stamp: null,
    exams: null,
    attendance: null,
    remark: null,
    exam: { name: 'Unit test', type: 'Weekly', year: '2026-27', dates: '2026-09-10 to 2026-09-12' },
    student: { fullName: 'Ravi', admissionNo: 'A1', rollNo: '1', section: 'Class 1 A' },
    subjects: [
      paper({ name: 'Maths', marks: '90', grade: 'A' }),
      paper({ name: 'Science', maxMarks: 50, passMarks: 18, marks: 'AB', failed: true }),
    ],
    total: 90,
    maxTotal: 150,
    percentage: 60,
    result: 'FAIL',
    grade: 'B',
    gradeRemark: 'Good',
    gpa: 6,
    sectionRank: 2,
    examRank: 3,
    gradeKey: 'A 75%+ · B 35%+',
    ...extra,
  });

  it('draws a page per card, with or without the optional parts', async () => {
    expect(isPdf(await reportCardsPdf([card()]))).toBe(true);
    expect(
      isPdf(
        await reportCardsPdf([card({ logo: PNG }), card({ logo: Buffer.from('not an image') })]),
      ),
    ).toBe(true);
    const bare = card({
      headerLine: null,
      footerNote: null,
      signatureLabels: [],
      student: { fullName: 'Gita', admissionNo: 'N1', rollNo: null, section: 'N1' },
      subjects: [paper({ name: 'Maths' })],
      percentage: null,
      result: 'INCOMPLETE',
      grade: null,
      gradeRemark: null,
      gpa: null,
      sectionRank: null,
      examRank: null,
      gradeKey: null,
    });
    expect(isPdf(await reportCardsPdf([bare, card({ result: 'PASS' })]))).toBe(true);
  });

  it('says so when there are no cards', async () => {
    expect(isPdf(await reportCardsPdf([]))).toBe(true);
  });
});

describe('InternalEvaluationController', () => {
  it('counts exam subjects that cover a chapter', async () => {
    const { prisma, db, cards } = setup();
    db.rows.examSubject = [
      { id: 's1', organizationId: ORG, chapterIds: ['c1', 'c2'] },
      { id: 's2', organizationId: ORG, chapterIds: ['c2'] },
    ];
    const c = new InternalEvaluationController(prisma as never, cards);
    expect(await c.chapterUsage(ORG, 'c1')).toEqual({ examSubjects: 1 });
    expect(await c.chapterUsage(ORG, 'c2')).toEqual({ examSubjects: 2 });
    expect(await c.chapterUsage(ORG, 'c9')).toEqual({ examSubjects: 0 });
  });

  it("passes the portal's calls on and sends the PDF with its name", async () => {
    const cards = fake<ReportCardsService>();
    const c = new InternalEvaluationController(fake() as never, cards);
    await routes(c, cards as never, [
      ['portalExams', [ORG, 'ravi'], 'portalExams', [ORG, 'ravi']],
      ['portalResult', [ORG, 'ravi', 'e1'], 'portalResult', [ORG, 'e1', 'ravi']],
    ]);
    cards.forPortal.mockResolvedValue({
      pdf: Buffer.from('%PDF'),
      fileName: 'Unit test A1 report card.pdf',
    } as never);
    const res = { set: jest.fn() };
    const file = await c.portalReportCard(ORG, 'ravi', 'e1', res as never);
    expect(file).toBeInstanceOf(StreamableFile);
    expect(cards.forPortal).toHaveBeenCalledWith(ORG, 'e1', 'ravi');
    expect(res.set).toHaveBeenCalledWith({
      'Content-Type': 'application/pdf',
      'Content-Length': '4',
      'X-File-Name': 'Unit%20test%20A1%20report%20card.pdf',
    });
  });
});

describe('InternalEvaluationController: the consolidated card', () => {
  it('asks for the consolidated PDF', async () => {
    const cards = fake<ReportCardsService>();
    cards.forPortal.mockResolvedValue({ pdf: Buffer.from('%PDF'), fileName: 'c.pdf' } as never);
    const c = new InternalEvaluationController(fake() as never, cards);
    await c.portalConsolidatedCard(ORG, 'ravi', 'e1', { set: jest.fn() } as never);
    expect(cards.forPortal).toHaveBeenCalledWith(ORG, 'e1', 'ravi', true);
  });
});

describe('EvaluationController', () => {
  const services = () => ({
    types: fake<ExamTypesService>(),
    exams: fake<ExamsService>(),
    marks: fake<MarksService>(),
    schemes: fake<GradingSchemesService>(),
    cards: fake<ReportCardsService>(),
    overview: fake<OverviewService>(),
    images: fake<BranchImagesService>(),
    previews: fake<ReportCardPreviewService>(),
    remarks: fake<RemarksService>(),
  });
  const controller = (s: ReturnType<typeof services>) =>
    new EvaluationController(
      s.types,
      s.exams,
      s.marks,
      s.schemes,
      s.cards,
      s.overview,
      s.images,
      s.previews,
      s.remarks,
    );
  const u = admin;

  it('passes each route to its service', async () => {
    const s = services();
    const c = controller(s);
    const body = { name: 'x' };
    await routes(c, s.types as never, [
      ['listTypes', [ORG, u], 'list', [ORG, u]],
      ['createType', [ORG, body, u], 'create', [ORG, body, u]],
      ['updateType', [ORG, 't', body, u], 'update', [ORG, 't', body, u]],
      ['deleteType', [ORG, 't', u], 'delete', [ORG, 't', u]],
    ]);
    await routes(c, s.exams as never, [
      ['listExams', [ORG, body, u], 'list', [ORG, body, u]],
      ['subjectOptions', [ORG, body, u], 'subjectOptions', [ORG, body, u]],
      ['createExam', [ORG, body, u], 'create', [ORG, body, u]],
      ['getExam', [ORG, 'e', u], 'get', [ORG, 'e', u]],
      ['updateExam', [ORG, 'e', body, u], 'update', [ORG, 'e', body, u]],
      ['deleteExam', [ORG, 'e', u], 'delete', [ORG, 'e', u]],
    ]);
    await routes(c, s.exams as never, [
      ['lock', [ORG, 'e', u], 'setStatus', [ORG, 'e', 'LOCKED', u]],
    ]);
    await routes(c, s.exams as never, [
      ['unlock', [ORG, 'e', u], 'setStatus', [ORG, 'e', 'OPEN', u]],
    ]);
    await routes(c, s.marks as never, [
      ['grid', [ORG, 'e', { sectionId: SECTION_A }, u], 'grid', [ORG, 'e', SECTION_A, u]],
      ['saveMarks', [ORG, 'e', body, u], 'save', [ORG, 'e', body, u]],
      ['upload', [ORG, 'e', body, u], 'upload', [ORG, 'e', body, u]],
      ['results', [ORG, 'e', {}, u], 'results', [ORG, 'e', undefined, u]],
      ['uploads', [ORG, 'e', u], 'listUploads', [ORG, 'e', u]],
      ['getUpload', [ORG, 'm', u], 'getUpload', [ORG, 'm', u]],
    ]);
    await routes(c, s.schemes as never, [
      ['listSchemes', [ORG, u], 'list', [ORG, u]],
      ['createScheme', [ORG, body, u], 'create', [ORG, body, u]],
      ['updateScheme', [ORG, 's', body, u], 'update', [ORG, 's', body, u]],
      ['deleteScheme', [ORG, 's', u], 'delete', [ORG, 's', u]],
    ]);
    const upload = { buffer: PNG };
    await routes(c, s.cards as never, [
      ['getReportCardSettings', [ORG, u], 'getSettings', [ORG, u]],
      ['updateReportCardSettings', [ORG, body, u], 'updateSettings', [ORG, body, u]],
      ['setLogo', [ORG, upload, u], 'setLogo', [ORG, upload, u]],
      ['removeLogo', [ORG, u], 'removeLogo', [ORG, u]],
    ]);
    await routes(c, s.overview as never, [
      ['examOverview', [ORG, 'e', u], 'exam', [ORG, 'e', u]],
      [
        'yearOverview',
        [ORG, { academicYearId: YEAR }, u],
        'year',
        [ORG, { academicYearId: YEAR }, u],
      ],
    ]);
  });

  it('passes branch images, previews, remarks and consolidated cards on (ADR-0043)', async () => {
    const s = services();
    const c = controller(s);
    const res = { set: jest.fn() };
    const upload = { buffer: PNG };
    await routes(c, s.images as never, [
      ['listBranchImages', [ORG, u], 'list', [ORG, u]],
      ['setBranchImage', [ORG, 'b', 'stamp', upload, u], 'set', [ORG, 'b', 'stamp', upload, u]],
      ['removeBranchImage', [ORG, 'b', 'stamp', u], 'remove', [ORG, 'b', 'stamp', u]],
    ]);
    await routes(c, s.remarks as never, [
      ['listRemarks', [ORG, 'e', { sectionId: 's' }, u], 'list', [ORG, 'e', 's', u]],
      ['saveRemarks', [ORG, 'e', {}, u], 'save', [ORG, 'e', {}, u]],
    ]);
    s.images.open.mockResolvedValue({
      file: { mimeType: 'image/png', sizeBytes: 1 },
      stream: Buffer.from('x'),
    } as never);
    expect(await c.getBranchImage(ORG, 'b', 'signature', u, res as never)).toBeInstanceOf(
      StreamableFile,
    );
    s.previews.preview.mockResolvedValue(Buffer.from('%PDF'));
    expect(await c.previewReportCard(ORG, {}, u, res as never)).toBeInstanceOf(StreamableFile);
    const card = { pdf: Buffer.from('%PDF'), fileName: 'c.pdf', count: 1 };
    s.cards.oneConsolidated.mockResolvedValue(card);
    s.cards.bulkConsolidated.mockResolvedValue(card);
    const period = { from: '2026-06-01' };
    expect(await c.consolidatedCard(ORG, 'e', 'ravi', period, u, res as never)).toBeInstanceOf(
      StreamableFile,
    );
    expect(s.cards.oneConsolidated).toHaveBeenCalledWith(ORG, 'e', 'ravi', period, u);
    expect(await c.bulkConsolidatedCards(ORG, 'e', period, u, res as never)).toBeInstanceOf(
      StreamableFile,
    );
  });

  it('sends report cards as PDF downloads and the logo as an image', async () => {
    const s = services();
    const c = controller(s);
    const res = { set: jest.fn() };
    s.cards.one.mockResolvedValue({
      pdf: Buffer.from('%PDF-1'),
      fileName: 'Rāvi card.pdf',
    } as never);
    expect(await c.reportCard(ORG, 'e', 'ravi', u, res as never)).toBeInstanceOf(StreamableFile);
    expect(s.cards.one).toHaveBeenCalledWith(ORG, 'e', 'ravi', u);
    expect(res.set).toHaveBeenLastCalledWith({
      'Content-Type': 'application/pdf',
      'Content-Length': '6',
      'Content-Disposition': "attachment; filename*=UTF-8''R%C4%81vi%20card.pdf",
      'Cache-Control': 'private, no-store',
    });
    s.cards.bulk.mockResolvedValue({
      pdf: Buffer.from('%PDF'),
      fileName: 'all.pdf',
      count: 2,
    } as never);
    expect(
      await c.bulkReportCards(ORG, 'e', { sectionId: SECTION_A }, u, res as never),
    ).toBeInstanceOf(StreamableFile);
    expect(s.cards.bulk).toHaveBeenCalledWith(ORG, 'e', { sectionId: SECTION_A }, u);

    s.cards.logo.mockResolvedValue({
      file: { mimeType: 'image/png', sizeBytes: 68 },
      stream: Buffer.from('x'),
    } as never);
    expect(await c.getLogo(ORG, u, res as never)).toBeInstanceOf(StreamableFile);
    expect(res.set).toHaveBeenLastCalledWith({
      'Content-Type': 'image/png',
      'Content-Length': '68',
      'Cache-Control': 'private, no-store',
    });
  });
});
