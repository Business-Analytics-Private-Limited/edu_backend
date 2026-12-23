/**
 * Unit tests of report cards, part 2 (ADR-0043): adding internal exams, consolidated results with
 * weights, which report each type of organization uses, remarks, branch signatures and stamps,
 * the brand color, the preview and attendance per month.
 */
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { AttendanceClient } from '@app/common/clients/attendance.client';
import type { FilesClient } from '@app/common/clients/files.client';
import type { IdentityClient } from '@app/common/clients/identity.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import type { OrganizationType } from '@app/common/organization-types';
import { academicWorld, CLASS_1, MATHS, SECTION_A, YEAR } from '@app/common/testing/academic-world';
import { BRANCH, fake, fakePrisma, ORG, OTHER_BRANCH, staff } from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { BranchImagesService } from './branch-images.service';
import { weighted } from './consolidated';
import { addCells } from './exam-parts';
import { ExamsService } from './exams.service';
import { isFailed, MarksService, type Cell } from './marks.service';
import { attendanceOf } from './monthly-attendance';
import { colorsOf } from './pdf-branding';
import * as pdf from './report-card-pdf';
import { RemarksService } from './remarks.service';
import { ReportCardPreviewService } from './report-card-preview.service';
import { ReportCardsService } from './report-cards.service';
import { assertReport } from './report-types';

const RIGHTS = [
  'evaluation.exam.view',
  'evaluation.exam.create',
  'evaluation.exam.update',
  'evaluation.exam.delete',
  'evaluation.marks.view',
  'evaluation.marks.enter',
  'evaluation.settings.update',
];
const admin = staff(RIGHTS);
const mainAdmin = staff(RIGHTS, { branchId: BRANCH });
const northAdmin = staff(RIGHTS, { branchId: OTHER_BRANCH });
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const upload = { originalname: 'x.png', mimetype: 'image/png', size: PNG.length, buffer: PNG };

const PEOPLE = ['ravi', 'sita'].map((studentId, i) => ({
  studentId,
  admissionNo: `A${i + 1}`,
  fullName: studentId,
  rollNo: String(i + 1),
  classId: SECTION_A,
  branchId: BRANCH,
}));

function setup(type: OrganizationType = 'SCHOOL') {
  const world = academicWorld();
  // Only the type changes: the school structure is enough for these rules.
  const organization = {
    ...world.organization,
    enabledModules: ['evaluation', 'attendance'],
    get type() {
      return type;
    },
  };
  const db = memoryDb(
    { examType: [{ id: 'wt', organizationId: ORG, name: 'Test', code: 'T' }] },
    schemaOf('evaluation'),
  );
  const prisma = fakePrisma(db as never) as never;
  const audit = fake<AuditService>();
  const students = fake<StudentsClient>();
  students.placementsDuring.mockImplementation(async (_org, _year, classIds: string[]) =>
    PEOPLE.filter((p) => classIds.includes(p.classId)),
  );
  const files = fake<FilesClient>();
  let n = 0;
  files.save.mockImplementation(async () => ({ id: `file-${++n}` }) as never);
  files.remove.mockResolvedValue(undefined);
  files.read.mockResolvedValue(PNG);
  const attendance = fake<AttendanceClient>();
  attendance.forStudent.mockResolvedValue({
    percentage: 100,
    days: [{ date: '2026-07-01', status: 'LATE' }],
  } as never);
  const { tenant, academic } = world;
  const exams = new ExamsService(prisma, audit, tenant, academic, students);
  const marks = new MarksService(prisma, audit, tenant, fake<IdentityClient>(), academic, students);
  const images = new BranchImagesService(prisma, audit, files, academic);
  const cards = new ReportCardsService(
    prisma,
    audit,
    files,
    tenant,
    academic,
    students,
    attendance,
    images,
  );
  const remarks = new RemarksService(prisma, audit, tenant, academic, students);
  const preview = new ReportCardPreviewService(prisma, tenant, academic, cards, images);
  jest.spyOn(tenant, 'organization').mockResolvedValue(organization as never);

  const exam = async (name: string, startsOn: string, max: number, extra: object = {}) =>
    (
      await exams.create(
        ORG,
        {
          examTypeId: 'wt',
          academicYearId: YEAR,
          name,
          classId: CLASS_1,
          startsOn,
          endsOn: startsOn,
          subjects: [{ subjectId: MATHS, maxMarks: max, passMarks: max * 0.35 }],
          ...extra,
        } as never,
        admin,
      )
    ).id;
  const mark = (examId: string, values: Record<string, number | 'AB' | 'EX'>) =>
    marks.save(
      ORG,
      examId,
      {
        sectionId: SECTION_A,
        entries: Object.entries(values).map(([studentId, v]) => ({
          studentId,
          subjectId: MATHS,
          ...(typeof v === 'number'
            ? { status: 'PRESENT', marks: v }
            : { status: v === 'AB' ? 'ABSENT' : 'EXEMPT' }),
        })),
      } as never,
      admin,
    );
  return {
    db,
    audit,
    files,
    attendance,
    exams,
    marks,
    images,
    cards,
    remarks,
    preview,
    exam,
    mark,
  };
}

/** What was drawn: the data given to the PDF by the last call. */
function drawn() {
  const spy = jest.spyOn(pdf, 'reportCardsPdf');
  return () => spy.mock.calls.at(-1)![0];
}

afterEach(() => jest.restoreAllMocks());

const present = (marks: number): Cell => ({ status: 'PRESENT', marks });
const absent: Cell = { status: 'ABSENT', marks: null };
const exempt: Cell = { status: 'EXEMPT', marks: null };

describe('addCells (internal + external)', () => {
  const part = (cell: Cell | undefined, maxMarks: number, passMarks: number | null) => ({
    cell,
    maxMarks,
    passMarks,
  });

  it('adds the marks and fails when one part is below its own pass marks', () => {
    expect(addCells([part(present(60), 80, 28), part(present(18), 20, 7)])).toEqual({
      status: 'PRESENT',
      marks: 78,
      maxMarks: 100,
      failed: false,
    });
    // 20 + 20 = 40 of 100 would pass on the total, but 20 of 80 is below 28.
    expect(addCells([part(present(20), 80, 28), part(present(20), 20, 7)])).toMatchObject({
      marks: 40,
      failed: true,
    });
  });

  it('waits for missing marks, counts absent as 0 and leaves exempt parts out', () => {
    expect(addCells([part(present(60), 80, 28), part(undefined, 20, 7)])).toBeUndefined();
    expect(addCells([part(present(60), 80, 28), part(absent, 20, null)])).toMatchObject({
      marks: 60,
      maxMarks: 100,
      failed: false,
    });
    expect(addCells([part(present(60), 80, 28), part(exempt, 20, 7)])).toMatchObject({
      marks: 60,
      maxMarks: 80,
    });
    expect(addCells([part(absent, 80, 28), part(absent, 20, 7)])).toMatchObject({
      status: 'ABSENT',
      failed: true,
    });
    expect(addCells([part(exempt, 80, 28)])!.status).toBe('EXEMPT');
  });
});

describe('weighted (consolidated)', () => {
  it('is the weighted average of the percentages', () => {
    const p = (weight: number, maxMarks: number, cell: Cell | undefined) => ({
      weight,
      maxMarks,
      cell,
    });
    // 20 % of 80 % + 80 % of 60 % = 64
    expect(weighted([p(20, 25, present(20)), p(80, 100, present(60))])).toEqual(present(64));
    expect(weighted([p(20, 25, absent), p(80, 100, present(60))])).toEqual(present(48));
    // Exempt: the other weight grows to 100 %.
    expect(weighted([p(20, 25, exempt), p(80, 100, present(60))])).toEqual(present(60));
    expect(weighted([p(20, 25, undefined), p(80, 100, present(60))])).toBeUndefined();
    expect(weighted([p(20, 25, absent)])!.status).toBe('ABSENT');
    expect(weighted([p(20, 25, exempt)])!.status).toBe('EXEMPT');
  });
});

describe('isFailed and colorsOf', () => {
  it('knows a failed mark', () => {
    expect(isFailed(undefined, 35)).toBe(false);
    expect(isFailed(absent, null)).toBe(false);
    expect(isFailed(absent, 35)).toBe(true);
    expect(isFailed(exempt, 35)).toBe(false);
    expect(isFailed({ ...present(40), failed: true }, 35)).toBe(true);
  });

  it('writes white on a dark color and black on a light one', () => {
    expect(colorsOf('#1d4ed8')).toMatchObject({ bar: '#1d4ed8', onBar: '#ffffff' });
    expect(colorsOf('#fde047').onBar).toBe('#000000');
    expect(colorsOf(null).bar).toBe('#e8e8e8');
  });
});

describe('internal exams', () => {
  it('are added to results, report card, overview figures and ranks', async () => {
    const env = setup();
    const internal = await env.exam('Internal', '2026-08-01', 20);
    const main = await env.exam('Final', '2026-09-10', 80, { internalExamIds: [internal] });
    await env.mark(internal, { ravi: 15, sita: 20 });
    await env.mark(main, { ravi: 70, sita: 20 });
    const got = await env.exams.get(ORG, main, admin);
    expect(got.internalExams).toMatchObject([{ id: internal, name: 'Internal', status: 'OPEN' }]);
    expect(got).toMatchObject({ consolidatedExams: [], ownWeight: null });

    const results = await env.marks.results(ORG, main, undefined, admin);
    expect(results.subjects[0]).toMatchObject({ maxMarks: 100, passMarks: 35 });
    const [ravi, sita] = results.students;
    expect(ravi).toMatchObject({ total: 85, maxTotal: 100, result: 'PASS', examRank: 1 });
    expect(sita).toMatchObject({ total: 40, result: 'FAIL', examRank: 2 });

    const last = drawn();
    await env.cards.one(ORG, main, 'ravi', admin);
    expect(last()[0].subjects[0]).toMatchObject({
      marks: '85',
      split: { internal: '15', external: '70' },
    });
    // The internal exam by itself is as before.
    expect((await env.marks.results(ORG, internal, undefined, admin)).students[0].maxTotal).toBe(
      20,
    );
  });

  it('keep the result incomplete until every mark is in', async () => {
    const env = setup();
    const internal = await env.exam('Internal', '2026-08-01', 20);
    const main = await env.exam('Final', '2026-09-10', 80, { internalExamIds: [internal] });
    await env.mark(main, { ravi: 70 });
    const results = await env.marks.results(ORG, main, undefined, admin);
    expect(results.students.map((s) => s.result)).toEqual(['INCOMPLETE', 'INCOMPLETE']);
    const last = drawn();
    await env.cards.one(ORG, main, 'ravi', admin);
    expect(last()[0].subjects[0].split).toEqual({ internal: '', external: '70' });
  });

  it('refuse wrong choices', async () => {
    const env = setup();
    const a = await env.exam('A', '2026-08-01', 20);
    const b = await env.exam('B', '2026-08-08', 20, { internalExamIds: [a] });
    const section = await env.exam('Section only', '2026-08-02', 20, { classId: SECTION_A });
    const refuses = (extra: object, message: RegExp) =>
      expect(env.exam('X', '2026-09-10', 80, extra)).rejects.toThrow(message);
    await refuses({ internalExamIds: ['missing'] }, /was not found/);
    await refuses({ internalExamIds: [b] }, /itself made of other exams/);
    await refuses({ internalExamIds: [section] }, /is not for/);
    await refuses(
      { internalExamIds: [a], consolidatedExams: [{ examId: a, weight: 10 }] },
      /chosen twice/,
    );
    await refuses(
      {
        consolidatedExams: [
          { examId: a, weight: 60 },
          { examId: section, weight: 40 },
        ],
      },
      /add up to 100 %/,
    );
    await expect(
      env.exams.update(ORG, a, { internalExamIds: [a] } as never, admin),
    ).rejects.toThrow(/part of itself/);
    await expect(
      env.exams.update(ORG, a, { internalExamIds: [section] } as never, admin),
    ).rejects.toThrow(/is not for|is a part of/);
    env.db.rows.exam.find((e) => e.id === section)!.academicYearId = 'other';
    await refuses({ internalExamIds: [section] }, /another academic year/);
  });

  it('are locked first, unlocked last, and not deleted while used', async () => {
    const env = setup();
    const internal = await env.exam('Internal', '2026-08-01', 20);
    const main = await env.exam('Final', '2026-09-10', 80, { internalExamIds: [internal] });
    await expect(env.exams.setStatus(ORG, main, 'LOCKED', admin)).rejects.toThrow(
      /Lock "Internal" first/,
    );
    await expect(env.exams.delete(ORG, internal, admin)).rejects.toThrow(/part of "Final"/);
    await env.exams.setStatus(ORG, internal, 'LOCKED', admin);
    await env.exams.setStatus(ORG, main, 'LOCKED', admin);
    await expect(env.exams.setStatus(ORG, internal, 'OPEN', admin)).rejects.toThrow(
      /Unlock "Final" first/,
    );
    await env.exams.setStatus(ORG, main, 'OPEN', admin);
    // Taken out again: an empty list.
    await env.exams.update(ORG, main, { internalExamIds: [] } as never, admin);
    expect((await env.exams.get(ORG, main, admin)).internalExams).toEqual([]);
    await env.exams.setStatus(ORG, internal, 'OPEN', admin);
  });
});

describe('consolidated report cards', () => {
  async function year() {
    const env = setup();
    const fa = await env.exam('FA1', '2026-07-10', 25);
    const annual = await env.exam('Annual', '2026-09-10', 100, {
      consolidatedExams: [{ examId: fa, weight: 20 }],
    });
    await env.mark(fa, { ravi: 20, sita: 'AB' });
    await env.mark(annual, { ravi: 60, sita: 90 });
    return { ...env, fa, annual };
  }

  it('weigh the exams, rank and print one column per exam', async () => {
    const env = await year();
    const exam = (await env.exams.list(ORG, {}, admin)).find((e) => e.id === env.annual)!;
    expect(exam).toMatchObject({ consolidatedExams: [{ id: env.fa, weight: 20 }], ownWeight: 80 });
    const last = drawn();
    const { count, fileName } = await env.cards.bulkConsolidated(ORG, env.annual, {}, admin);
    expect(count).toBe(2);
    expect(fileName).toBe('Annual all consolidated report cards.pdf');
    const [ravi, sita] = last();
    expect(ravi).toMatchObject({
      exams: [
        { name: 'FA1', weight: 20 },
        { name: 'Annual', weight: 80 },
      ],
      percentage: 64, // 80 % of 20 + 60 % of 80
      maxTotal: 100,
      result: 'PASS',
      examRank: 2,
    });
    expect(ravi.subjects[0]).toMatchObject({ marks: '64', inExams: ['20/25', '60/100'] });
    expect(sita).toMatchObject({ percentage: 72, examRank: 1 });
    expect(sita.subjects[0].inExams).toEqual(['AB', '90/100']);
  });

  it('count only the exams of a period', async () => {
    const env = await year();
    const last = drawn();
    await env.cards.oneConsolidated(ORG, env.annual, 'ravi', { to: '2026-07-31' }, admin);
    expect(last()[0]).toMatchObject({ exams: [{ name: 'FA1', weight: 20 }], percentage: 80 });
    await expect(
      env.cards.oneConsolidated(ORG, env.annual, 'ravi', { from: '2027-01-01' }, admin),
    ).rejects.toThrow(/in that period/);
  });

  it('need the exams to be chosen, and a locked exam for parents', async () => {
    const env = await year();
    await expect(env.cards.oneConsolidated(ORG, env.fa, 'ravi', {}, admin)).rejects.toThrow(
      /no consolidated report card/,
    );
    await expect(env.cards.forPortal(ORG, env.annual, 'ravi', true)).rejects.toThrow(
      NotFoundException,
    );
    await env.exams.setStatus(ORG, env.fa, 'LOCKED', admin);
    await env.exams.setStatus(ORG, env.annual, 'LOCKED', admin);
    expect((await env.cards.forPortal(ORG, env.annual, 'ravi', true)).pdf.length).toBeGreaterThan(
      0,
    );
    expect((await env.cards.portalResult(ORG, env.annual, 'ravi')).exam.consolidated).toBe(true);
  });
});

describe('reports by type of organization', () => {
  it('follow the list', async () => {
    expect(() => assertReport('ENGINEERING', 'progressReport')).toThrow(ForbiddenException);
    expect(() => assertReport('INTERMEDIATE', 'consolidated')).toThrow(ForbiddenException);
    expect(() => assertReport('INTERMEDIATE', 'reportCard')).not.toThrow();
    expect(() => assertReport('DEGREE', 'internalExams')).not.toThrow();
    expect((await setup('DEGREE').cards.getSettings(ORG, admin)).reports).toEqual({
      reportCard: true,
      internalExams: true,
      consolidated: false,
      progressReport: false,
    });
  });
});

describe('RemarksService', () => {
  it('saves, prints and removes remarks while the exam is open', async () => {
    const env = setup();
    const exam = await env.exam('Annual', '2026-09-10', 100);
    const save = (remark: string, actor = admin, studentId = 'ravi') =>
      env.remarks.save(
        ORG,
        exam,
        { sectionId: SECTION_A, entries: [{ studentId, remark }] },
        actor,
      );
    expect(await save('  Good work ')).toEqual({ saved: 1, removed: 0 });
    const list = await env.remarks.list(ORG, exam, SECTION_A, mainAdmin);
    expect(list.canEnter).toBe(true);
    expect(list.students.map((s) => s.remark)).toEqual(['Good work', null]);
    const last = drawn();
    await env.cards.one(ORG, exam, 'ravi', admin);
    expect(last()[0].remark).toBe('Good work');
    expect(await save('')).toEqual({ saved: 0, removed: 1 });
    await expect(save('x', admin, 'someone')).rejects.toThrow(/not in this section/);
    // Another branch's admin can neither read nor write them.
    await expect(save('x', northAdmin)).rejects.toThrow(ForbiddenException);
    await expect(env.remarks.list(ORG, exam, SECTION_A, northAdmin)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(env.remarks.list(ORG, exam, 'nowhere', admin)).rejects.toThrow(
      BadRequestException,
    );
    await env.exams.setStatus(ORG, exam, 'LOCKED', admin);
    await expect(save('late')).rejects.toThrow(/locked/);
  });
});

describe('BranchImagesService', () => {
  it('keeps a signature and a stamp per branch, for those who look after it', async () => {
    const env = setup();
    await env.images.set(ORG, BRANCH, 'signature', upload, mainAdmin);
    await env.images.set(ORG, BRANCH, 'signature', upload, mainAdmin);
    expect(env.files.remove).toHaveBeenCalledWith(['file-1'], mainAdmin); // the replaced one
    expect(await env.images.list(ORG, mainAdmin)).toEqual([
      { branchId: BRANCH, name: 'Main', hasSignature: true, hasStamp: false },
    ]);
    await expect(env.images.set(ORG, OTHER_BRANCH, 'stamp', upload, mainAdmin)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(env.images.open(ORG, BRANCH, 'signature', northAdmin)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(env.images.open(ORG, BRANCH, 'stamp', admin)).rejects.toThrow(NotFoundException);
    await env.images.open(ORG, BRANCH, 'signature', admin);
    expect(env.files.open).toHaveBeenCalledWith('file-2', admin);
    const text = { ...upload, buffer: Buffer.from('GIF89a') };
    await expect(env.images.set(ORG, BRANCH, 'stamp', text, admin)).rejects.toThrow(/PNG or JPG/);

    const exam = await env.exam('Annual', '2026-09-10', 100);
    const last = drawn();
    await env.cards.one(ORG, exam, 'ravi', admin);
    expect(last()[0].signature).toEqual(PNG);
    expect(last()[0].stamp).toBeNull();
    expect(last()[0].attendance).toMatchObject({ marked: 1, present: 1, late: 1 });
    await env.images.remove(ORG, BRANCH, 'signature', admin);
    expect((await env.images.list(ORG, mainAdmin))[0].hasSignature).toBe(false);
  });

  it('removes a new file that could not be saved', async () => {
    const env = setup();
    env.audit.log.mockRejectedValueOnce(new Error('no'));
    await expect(env.images.set(ORG, BRANCH, 'stamp', upload, admin)).rejects.toThrow('no');
    expect(env.files.remove).toHaveBeenCalledWith(['file-1'], admin);
  });
});

describe('ReportCardPreviewService', () => {
  it('draws what is typed over what is saved, and saves nothing', async () => {
    const env = setup();
    await env.cards.updateSettings(
      ORG,
      { headerLine: 'Saved', primaryColor: '#112233', watermark: false },
      admin,
    );
    const last = drawn();
    await env.preview.preview(
      ORG,
      { title: 'Typed', primaryColor: '#445566', branchId: BRANCH },
      mainAdmin,
    );
    expect(last()[0]).toMatchObject({
      title: 'Typed',
      headerLine: 'Saved',
      primaryColor: '#445566',
      watermark: false,
      branchName: 'Main',
    });
    await env.preview.preview(ORG, { headerLine: '', card: 'CONSOLIDATED' }, admin);
    expect(last()[0]).toMatchObject({ headerLine: null, primaryColor: '#112233' });
    expect(last()[0].exams).toHaveLength(3);
    expect((await env.preview.preview(ORG, { card: 'PROGRESS' }, admin)).subarray(0, 4)).toEqual(
      Buffer.from('%PDF'),
    );
    expect((await env.cards.getSettings(ORG, admin)).primaryColor).toBe('#112233');
    // The whole organization's preview needs the permission there.
    await expect(env.preview.preview(ORG, {}, mainAdmin)).rejects.toThrow(ForbiddenException);
    await expect(setup('DEGREE').preview.preview(ORG, { card: 'PROGRESS' }, admin)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('fits a long card on more pages', async () => {
    const env = setup();
    const last = drawn();
    await env.preview.preview(ORG, {}, admin);
    const [card] = last();
    const subjects = Array.from({ length: 60 }, () => card.subjects[0]);
    const long = await pdf.reportCardsPdf([{ ...card, logo: PNG, subjects }]);
    expect(long.toString('latin1').match(/\/Type \/Page\b/g)!.length).toBeGreaterThan(1);
  });
});

describe('attendanceOf', () => {
  it('leaves out students without attendance or when the service fails', async () => {
    const client = fake<AttendanceClient>();
    client.forStudent.mockImplementation(async (_org, id: string) => {
      if (id === 'broken') throw new Error('down');
      return {
        percentage: null,
        days: id === 'none' ? [] : [{ date: '2026-07-01', status: 'ABSENT' }],
      } as never;
    });
    const got = await attendanceOf(
      client,
      ORG,
      ['ravi', 'none', 'broken'],
      '2026-06-01',
      '2026-07-31',
    );
    expect([...got.keys()]).toEqual(['ravi']);
    expect(got.get('ravi')).toMatchObject({ absent: 1, late: 0 });
  });
});
