/**
 * Unit tests of public exams and progress reports (ADR-0042): the rules (headings, marks, totals,
 * overall percentage, CPI, attendance per month), the types and uploads on an in-memory
 * database, the progress report, the marks report and the PDF.
 */
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { AttendanceClient, StudentAttendance } from '@app/common/clients/attendance.client';
import type { FilesClient } from '@app/common/clients/files.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import {
  academicWorld,
  CLASS_1,
  MATHS,
  SCIENCE,
  SECTION_A,
  YEAR,
} from '@app/common/testing/academic-world';
import { BRANCH, fake, fakePrisma, ORG, OTHER_BRANCH, staff } from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { classFigures } from './marks.service';
import { BranchImagesService } from './branch-images.service';
import { monthly } from './monthly-attendance';
import { cpiSeries, ProgressReportsService } from './progress-reports.service';
import {
  overallOf,
  readHeading,
  readNumber,
  readPaperMark,
  totalsOf,
  type Paper,
} from './public-exam-rules';
import { PublicExamsService } from './public-exams.service';
import { ReportCardsService } from './report-cards.service';

const PERMISSIONS = [
  'evaluation.exam.view',
  'evaluation.marks.view',
  'evaluation.marks.import',
  'evaluation.settings.update',
];
const admin = staff(PERMISSIONS);
const northAdmin = staff(PERMISSIONS, { branchId: OTHER_BRANCH });

const PEOPLE = [
  { id: 'ravi', studentId: 'ravi', admissionNo: 'A1', fullName: 'Ravi', rollNo: '1' },
  { id: 'sita', studentId: 'sita', admissionNo: 'A2', fullName: 'Sita', rollNo: '2' },
].map((p) => ({ ...p, classId: SECTION_A, branchId: BRANCH }));

const ATTENDANCE = {
  counts: { PRESENT: 2, ABSENT: 1, LATE: 0, HALF_DAY: 1, ON_LEAVE: 1 },
  percentage: 62.5,
  days: [
    { date: '2026-07-01', status: 'PRESENT' },
    { date: '2026-07-02', status: 'HALF_DAY' },
    { date: '2026-06-30', status: 'ABSENT' },
    { date: '2026-07-03', status: 'LATE' },
    { date: '2026-07-04', status: 'ON_LEAVE' },
  ],
} as unknown as StudentAttendance;

function setup(data: Record<string, object[]> = {}) {
  const world = academicWorld();
  const db = memoryDb(data as never, schemaOf('evaluation'));
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  const students = fake<StudentsClient>();
  students.placementsDuring.mockImplementation(
    async (_org, _year, classIds: string[]) =>
      PEOPLE.filter((p) => classIds.includes(p.classId)) as never,
  );
  students.many.mockImplementation(
    async (_org, ids: string[]) => PEOPLE.filter((p) => ids.includes(p.id)) as never,
  );
  students.find.mockImplementation(
    async (_org, id: string) => (PEOPLE.find((p) => p.id === id) ?? null) as never,
  );
  students.byAdmissionNos.mockImplementation(
    async (_org, nos: string[]) =>
      PEOPLE.filter((p) => nos.some((n) => n.toUpperCase() === p.admissionNo)) as never,
  );
  students.portalStudents.mockImplementation(
    async (_org, ids: string[]) =>
      ids.map((id) => ({
        ...PEOPLE.find((p) => p.id === id)!,
        surname: 'K',
        enrolments: [{ classId: SECTION_A, academicYearId: YEAR, rollNo: '1' }],
        guardians: [{ relation: 'FATHER', isPrimary: true, guardian: { fullName: 'Rao' } }],
      })) as never,
  );
  const attendance = fake<AttendanceClient>();
  attendance.forStudent.mockResolvedValue(ATTENDANCE);
  const publicExams = new PublicExamsService(
    prisma as never,
    audit,
    world.tenant,
    world.academic,
    students,
  );
  const files = fake<FilesClient>();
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
  const reports = new ProgressReportsService(
    prisma as never,
    audit,
    world.tenant,
    world.academic,
    students,
    attendance,
    publicExams,
    cards,
    images,
  );
  return { db, audit, attendance, publicExams, reports };
}

/** Two exams of one type: Ravi 120 of 150 then 90 of 150; Sita 60, then absent for all of it. */
const TWO_EXAMS = {
  examType: [{ id: 'mains', organizationId: ORG, name: 'JEE Main', code: 'MAINS', sortOrder: 1 }],
  exam: ['2026-07-05', '2026-07-12'].map((day, i) => ({
    id: `e${i + 1}`,
    organizationId: ORG,
    examTypeId: 'mains',
    academicYearId: YEAR,
    name: `Mains ${i + 1}`,
    classId: CLASS_1,
    branchId: null,
    startsOn: new Date(day),
    endsOn: new Date(day),
    status: 'OPEN',
  })),
  examSubject: ['e1', 'e2'].flatMap((examId) => [
    { id: `${examId}m`, organizationId: ORG, examId, subjectId: MATHS, maxMarks: 100 },
    { id: `${examId}s`, organizationId: ORG, examId, subjectId: SCIENCE, maxMarks: 50 },
  ]),
  examMark: [
    ['e1', 'ravi', 80, 40],
    ['e1', 'sita', 40, 20],
    ['e2', 'ravi', 60, 30],
    ['e2', 'sita', null, null],
  ].flatMap(([examId, studentId, maths, science]) =>
    [
      [`${examId}m`, maths],
      [`${examId}s`, science],
    ].map(([examSubjectId, marks]) => ({
      organizationId: ORG,
      examId,
      examSubjectId,
      studentId,
      classId: SECTION_A,
      branchId: BRANCH,
      marks,
      status: marks === null ? 'ABSENT' : 'PRESENT',
    })),
  ),
};

describe('public exam rules', () => {
  const phy: Paper = { id: 'p', code: 'PHY', name: 'Physics', maxMarks: 60 };
  const eng: Paper = { id: 'e', code: 'ENG', name: 'English', maxMarks: 100 };

  it('reads headings as people write them', () => {
    expect(readHeading('Physics Marks', [phy])).toEqual({ paper: phy });
    expect(readHeading('Hall Ticket No.', [phy])).toEqual({ field: 'hallTicket' });
    expect(readHeading('%', [phy])).toEqual({ field: 'percentage' });
    expect(readHeading('Colour', [phy])).toBeNull();
  });

  it('reads marks: absent, blank, limits, and negative only in entrance exams', () => {
    expect(readPaperMark('AB', phy, 'FIRST_YEAR')).toBeNull();
    expect(readPaperMark('#N/A', phy, 'FIRST_YEAR')).toBeUndefined();
    expect(readPaperMark('-4', phy, 'ENTRANCE')).toBe(-4);
    expect(() => readPaperMark('-4', phy, 'FIRST_YEAR')).toThrow('below 0');
    expect(() => readPaperMark('61', phy, 'FIRST_YEAR')).toThrow('above 60');
    expect(() => readNumber('x', 'Total', 10)).toThrow('not a number');
    expect(readNumber('95.5%', 'Per', 100)).toBe(95.5);
  });

  it("adds up the papers, unless the sheet has the board's own total", () => {
    const marks = [
      { paper: phy, marks: 30 },
      { paper: eng, marks: null },
    ];
    const none = { total: null, maxTotal: null, percentage: null };
    expect(totalsOf(marks, none)).toEqual({ total: 30, maxTotal: 160, percentage: 18.75 });
    expect(totalsOf(marks, { total: 40, maxTotal: 80, percentage: null })).toEqual({
      total: 40,
      maxTotal: 80,
      percentage: 50,
    });
    expect(totalsOf([], none)).toEqual(none);
  });

  it('gives the overall percentage of both years; a lower betterment changes nothing', () => {
    const first = { stage: 'FIRST_YEAR' as const, total: 400, maxTotal: 470 };
    const second = { stage: 'SECOND_YEAR' as const, total: 500, maxTotal: 530 };
    const better = { stage: 'FIRST_YEAR_BETTERMENT' as const, total: 450, maxTotal: 470 };
    expect(overallOf([first])).toBeNull();
    expect(overallOf([first, second])?.percentage).toBe(90);
    expect(overallOf([first, second, better])?.percentage).toBe(95);
    expect(overallOf([first, second, { ...better, total: 60 }])?.percentage).toBe(90);
  });
});

describe('progress report calculations', () => {
  it('CPI: the average percentage so far, without exams the student missed', () => {
    const exam = (percentage: number | null, total = 1, result = 'COMPLETE') => ({
      percentage,
      total,
      result,
    });
    expect(
      cpiSeries([exam(0, 0), exam(80), exam(60), exam(0, 0), exam(70, 1, 'INCOMPLETE')]),
    ).toEqual([null, 80, 70, 70, 70]);
  });

  it('class figures leave out who wrote nothing', () => {
    const row = (total: number, status = 'PRESENT') => ({
      complete: true,
      total,
      cells: new Map([['m', { status, marks: total }]]) as never,
    });
    expect(classFigures([row(10), row(0, 'ABSENT'), row(30)])).toEqual({
      students: 2,
      averageTotal: 20,
      topFive: [30, 10],
    });
  });

  it('attendance per month', () => {
    expect(monthly(ATTENDANCE)).toEqual({
      months: [
        { month: '2026-06', marked: 1, present: 0, absent: 1, late: 0 },
        { month: '2026-07', marked: 4, present: 2.5, absent: 0.5, late: 1 },
      ],
      marked: 5,
      present: 2.5,
      absent: 1.5,
      late: 1,
      percentage: 62.5,
    });
  });
});

describe('PublicExamsService', () => {
  const typeOf = async (s: ReturnType<typeof setup>, code: string) => {
    await s.publicExams.addUsual(ORG, admin);
    return (await s.publicExams.listTypes(ORG)).find((t) => t.code === code)!;
  };
  const sheet = (typeId: string, rows: object[], dryRun = false) =>
    ({ typeId, academicYearId: YEAR, dryRun, rows }) as never;

  it('adds, changes and deletes types; only an organization-wide admin may', async () => {
    const s = setup();
    const type = await typeOf(s, 'JEE-MAIN');
    expect((await s.publicExams.addUsual(ORG, admin)).added).toEqual([]);
    expect(type.papers.map((p) => p.maxMarks)).toEqual([100, 100, 100]);
    await s.publicExams.updateType(
      ORG,
      type.id,
      { papers: [{ code: 'mat', name: 'Maths', maxMarks: 120 }] },
      admin,
    );
    const changed = (await s.publicExams.listTypes(ORG)).find((t) => t.id === type.id)!;
    expect(changed.papers).toMatchObject([{ code: 'MAT', maxMarks: 120 }]);
    const twice = [1, 2].map(() => ({ code: 'X', name: 'X', maxMarks: 1 }));
    await expect(s.publicExams.updateType(ORG, type.id, { papers: twice }, admin)).rejects.toThrow(
      BadRequestException,
    );
    expect(() => s.publicExams.deleteType(ORG, type.id, northAdmin)).toThrow(ForbiddenException);
    await expect(s.publicExams.deleteType(ORG, type.id, admin)).resolves.toEqual({ deleted: true });
    await expect(s.publicExams.deleteType(ORG, type.id, admin)).rejects.toThrow(NotFoundException);
  });

  it('checks and saves a sheet, and refuses sheets it cannot read', async () => {
    const s = setup();
    const { id } = await typeOf(s, 'EAMCET');
    const rows = [
      { 'Adm No': 'a1', Maths: 70, Phy: 30, Che: -2, 'Local Rank': 512, Colour: 'red' },
      { 'Adm No': 'A1', Maths: 1 },
      { 'Adm No': '', Maths: 1 },
      { 'Adm No': 'A2', Maths: 99 },
      { 'Adm No': 'A2x', Maths: 9 },
    ];
    const check = await s.publicExams.upload(ORG, sheet(id, rows, true), admin);
    expect(check).toMatchObject({ readyRows: 1, saved: 0, unknownColumns: ['Colour'] });
    expect(check.excluded.map((e) => e.row)).toEqual([3, 4, 5, 6]);
    await s.publicExams.upload(ORG, sheet(id, rows), admin);
    const list = await s.publicExams.list(ORG, { page: 1, pageSize: 20 } as never, admin);
    expect(list.items).toMatchObject([
      { total: 98, maxTotal: 160, categoryRank: 512, student: { admissionNo: 'A1' } },
    ]);
    await expect(s.publicExams.deleteType(ORG, id, admin)).rejects.toThrow('has 1 result');

    for (const bad of [
      [{ Maths: 1 }],
      [{ admissionNo: 'A1', Colour: 'red' }],
      [{ admissionNo: 'A1', MAT: 1, Maths: 1 }],
      [{ admissionNo: 'A1', 'Adm No': 'A1', MAT: 1 }],
    ])
      await expect(s.publicExams.upload(ORG, sheet(id, bad), admin)).rejects.toThrow(
        BadRequestException,
      );
    // Another branch's admin: the row is left out, and the result can't be seen or deleted.
    const north = await s.publicExams.upload(ORG, sheet(id, rows.slice(0, 1)), northAdmin);
    expect(north).toMatchObject({ saved: 0, excluded: [{ row: 2 }] });
    const result = list.items[0].id;
    await expect(s.publicExams.deleteResult(ORG, result, northAdmin)).rejects.toThrow(
      NotFoundException,
    );
    await s.publicExams.deleteResult(ORG, result, admin);
    expect(await s.db.publicExamResult.count({})).toBe(0);
  });
});

describe('ProgressReportsService', () => {
  it('shows each exam type with ranks, CPI and class figures', async () => {
    const { reports } = setup(TWO_EXAMS);
    const report = await reports.one(ORG, 'ravi', {}, admin);
    expect(report.student).toMatchObject({ fullName: 'Ravi K', parentName: 'Rao' });
    expect(report.examTypes[0].exams).toMatchObject([
      { total: 120, percentage: 80, rank: 1, cpi: 80, classFigures: { averageTotal: 90 } },
      { total: 90, percentage: 60, cpi: 70, classFigures: { averageTotal: 90, topFive: [90] } },
    ]);
    const sita = await reports.one(ORG, 'sita', { from: '2026-07-10' }, admin);
    expect(sita.examTypes[0].exams).toMatchObject([{ name: 'Mains 2', cpi: null, rank: null }]);
  });

  it('refuses other branches, unknown students and turned-around dates', async () => {
    const { reports } = setup(TWO_EXAMS);
    await expect(reports.one(ORG, 'ravi', {}, northAdmin)).rejects.toThrow(ForbiddenException);
    await expect(reports.one(ORG, 'x', {}, admin)).rejects.toThrow(NotFoundException);
    const dates = { from: '2026-08-01', to: '2026-07-01' };
    await expect(reports.one(ORG, 'ravi', dates, admin)).rejects.toThrow(BadRequestException);
    await expect(
      reports.marksReport(ORG, { ...dates, studentIds: [], examTypeIds: [] }, admin),
    ).rejects.toThrow(BadRequestException);
  });

  it('draws the PDFs, also when the attendance service does not answer', async () => {
    const { reports, attendance, publicExams, audit } = setup(TWO_EXAMS);
    await publicExams.addUsual(ORG, admin);
    const types = await publicExams.listTypes(ORG);
    for (const code of ['JR-IPE', 'SR-IPE']) {
      const typeId = types.find((t) => t.code === code)!.id;
      const rows = [{ admissionNo: 'A1', SAN: 90, ENG: 'AB', hallTicket: 'H1' }];
      await publicExams.upload(ORG, { typeId, academicYearId: YEAR, rows } as never, admin);
    }
    const one = await reports.onePdf(ORG, 'ravi', { from: '2026-06-01' }, admin);
    expect(one.pdf.subarray(0, 4).toString()).toBe('%PDF');
    attendance.forStudent.mockRejectedValue(new Error('down'));
    const section = { sectionId: SECTION_A, academicYearId: YEAR };
    const many = await reports.sectionPdf(ORG, section, admin);
    expect(many.pdf.length).toBeGreaterThan(1000);
    expect(audit.log).toHaveBeenLastCalledWith(
      expect.anything(),
      admin,
      expect.objectContaining({ action: 'print progress reports' }),
    );
  });

  it('gives the marks report, counting exams missed', async () => {
    const { reports } = setup(TWO_EXAMS);
    const dto = {
      studentIds: ['sita', 'ravi'],
      examTypeIds: ['mains'],
      from: '2026-07-01',
      to: '2026-07-31',
    };
    const report = await reports.marksReport(ORG, dto, admin);
    expect(report.exams).toHaveLength(2);
    expect(report.students).toMatchObject([
      { admissionNo: 'A1', attended: 2, absent: 0 },
      { admissionNo: 'A2', attended: 1, absent: 1 },
    ]);
    expect((await reports.marksReport(ORG, dto, northAdmin)).students).toEqual([]);
  });
});
