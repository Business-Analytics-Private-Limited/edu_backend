/**
 * Unit tests of attendance reports and exports (ADR-0039) on an in-memory database: the daily,
 * monthly register, student percentage, defaulters, class summary and staff reports, who may
 * see and download them, and the CSV / Excel / PDF writers. "Today" is Thursday 2026-12-03.
 */
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type { AuditService } from '@app/common/audit/audit.service';
import type { IdentityClient } from '@app/common/clients/identity.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import { academicWorld, SECTION_A, SECTION_B, YEAR } from '@app/common/testing/academic-world';
import { BRANCH, fake, fakePrisma, ORG, OTHER_BRANCH, staff } from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { AttendanceSettingsService } from './attendance-settings.service';
import { exportTable, MIME, pageOf, toCsv, type ReportTable } from './report-export';
import { ReportsService } from './reports.service';
import { parseDay } from './working-days';

const TODAY = '2026-12-03';
const viewer = staff(['attendance.report.view'], { branchId: BRANCH });
const exporter = staff(
  ['attendance.report.view', 'attendance.report.export', 'attendance.staff.view'],
  { branchId: BRANCH },
);
const T1 = '0193c000-0000-7000-8000-0000000000b1';

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(`${TODAY}T06:00:00Z`),
    doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'],
  });
});
afterAll(() => jest.useRealTimers());

const PEOPLE = [
  { id: 'ravi', fullName: 'Ravi', admissionNo: 'A1', rollNo: '1', classId: SECTION_A },
  { id: 'sita', fullName: 'Sita', admissionNo: 'A2', rollNo: '2', classId: SECTION_A },
  { id: 'anil', fullName: 'Anil', admissionNo: 'B1', rollNo: null, classId: SECTION_B },
];

function setup() {
  const world = academicWorld();
  const rec = (studentId: string, classId: string, day: string, status: string) => ({
    organizationId: ORG,
    branchId: BRANCH,
    studentId,
    classId,
    academicYearId: YEAR,
    date: parseDay(day),
    period: 0,
    status,
    isCurrent: true,
  });
  const db = memoryDb(
    {
      attendanceRecord: [
        rec('ravi', SECTION_A, '2026-12-01', 'PRESENT'),
        rec('ravi', SECTION_A, '2026-12-02', 'PRESENT'),
        rec('ravi', SECTION_A, TODAY, 'LATE'),
        rec('sita', SECTION_A, '2026-12-01', 'ABSENT'),
        rec('sita', SECTION_A, '2026-12-02', 'ABSENT'),
        rec('sita', SECTION_A, TODAY, 'PRESENT'),
        rec('anil', SECTION_B, TODAY, 'HALF_DAY'),
      ],
      attendanceStaffRecord: [
        {
          organizationId: ORG,
          branchId: BRANCH,
          userId: T1,
          date: parseDay('2026-12-01'),
          status: 'PRESENT',
          isCurrent: true,
        },
      ],
    },
    schemaOf('attendance'),
  );
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  const students = fake<StudentsClient>();
  students.countsBySection.mockResolvedValue(
    new Map([
      [SECTION_A, 2],
      [SECTION_B, 1],
    ]) as never,
  );
  // Ravi only is placed at the end of the month; Sita has records there too.
  students.placedIn.mockResolvedValue([{ studentId: 'ravi' }] as never);
  students.many.mockImplementation(
    async (_o, ids: string[]) => PEOPLE.filter((p) => ids.includes(p.id)) as never,
  );
  students.rollNos.mockImplementation(
    async (_o, _c, ids: string[]) =>
      new Map(PEOPLE.filter((p) => ids.includes(p.id)).map((p) => [p.id, p.rollNo])) as never,
  );
  const identity = fake<IdentityClient>();
  identity.staffAtBranch.mockResolvedValue([
    { id: T1, name: 'Lakshmi', roleNames: ['Teacher', 'Warden'] },
  ] as never);
  const settings = new AttendanceSettingsService(
    prisma as never,
    audit,
    world.academic,
    world.tenant,
  );
  const reports = new ReportsService(prisma as never, world.academic, students, identity, settings);
  return { world, db, students, reports };
}

describe('ReportsService', () => {
  it("shows a branch's day", async () => {
    const { reports } = setup();
    const t = await reports.build(ORG, 'daily', { branchId: BRANCH } as never, viewer);
    expect(t.title).toBe('Daily attendance');
    expect(t.subtitle).toBe('Main · 3 Dec 2026');
    expect(t.rows).toEqual([
      {
        section: 'Class 1 › A',
        students: 2,
        marked: 'Yes',
        present: 1,
        absent: 0,
        late: 1,
        halfDay: 0,
        leave: 0,
        percentage: 100,
      },
      {
        section: 'Class 1 › B',
        students: 1,
        marked: 'Yes',
        present: 0,
        absent: 0,
        late: 0,
        halfDay: 1,
        leave: 0,
        percentage: 50,
      },
    ]);
    const outOfYear = await reports.build(
      ORG,
      'daily',
      { branchId: BRANCH, date: '2026-05-04' } as never,
      viewer,
    );
    expect(outOfYear.rows).toEqual([]);
  });

  it("lays out a section's month, day by day", async () => {
    const { reports } = setup();
    const t = await reports.build(ORG, 'monthly-register', { classId: SECTION_A } as never, viewer);
    expect(t.columns).toHaveLength(2 + 31 + 3);
    expect(
      t.rows.map((r) => [
        r.name,
        r['2026-12-01'],
        r['2026-12-03'],
        r['2026-12-06'],
        r['2026-12-04'],
        r.percentage,
      ]),
    ).toEqual([
      ['Ravi', 'P', 'L', '-', '', 100],
      ['Sita', 'A', 'P', '-', '', 33.3],
    ]);
    expect(t.subtitle).toContain('Main · 2026-12');
    const past = await reports.build(
      ORG,
      'monthly-register',
      { classId: SECTION_A, month: '2026-05' } as never,
      viewer,
    );
    expect(past.rows).toEqual([]);
    await expect(
      reports.build(ORG, 'monthly-register', { branchId: BRANCH } as never, viewer),
    ).rejects.toThrow('Choose a section');
  });

  it('gives each student their percentage, and the defaulters', async () => {
    const { reports } = setup();
    const all = await reports.build(
      ORG,
      'student-percentage',
      { branchId: BRANCH } as never,
      viewer,
    );
    expect(all.rows.map((r) => [r.name, r.section, r.percentage])).toEqual([
      ['Ravi', expect.stringContaining('A'), 100],
      ['Sita', expect.stringContaining('A'), 33.3],
      ['Anil', expect.stringContaining('B'), 50],
    ]);
    expect(all.subtitle).toBe('Main · 1 Dec 2026 to 3 Dec 2026');
    const section = await reports.build(
      ORG,
      'student-percentage',
      { classId: SECTION_B, from: '2026-11-01', to: TODAY } as never,
      viewer,
    );
    expect(section.rows.map((r) => r.name)).toEqual(['Anil']);
    const low = await reports.build(ORG, 'defaulters', { branchId: BRANCH } as never, viewer);
    expect(low.title).toBe('Defaulters (under 75%)');
    expect(low.rows.map((r) => [r.name, r.percentage])).toEqual([
      ['Sita', 33.3],
      ['Anil', 50],
    ]);
  });

  it('shows a student who changed section once, in the section of their latest day', async () => {
    const { db, reports } = setup();
    const [first] = await db.attendanceRecord.findMany({ where: { studentId: 'anil' } });
    await db.attendanceRecord.create({
      data: {
        ...first,
        id: undefined,
        classId: SECTION_A,
        date: parseDay('2026-12-01'),
        status: 'PRESENT',
      },
    });
    const table = await reports.build(
      ORG,
      'student-percentage',
      { branchId: BRANCH } as never,
      viewer,
    );
    const anil = table.rows.filter((r) => r.name === 'Anil');
    expect(anil).toHaveLength(1);
    expect(anil[0]).toMatchObject({ section: expect.stringContaining('B'), percentage: 75 });
  });

  it('sums up each section of a branch', async () => {
    const { reports } = setup();
    const t = await reports.build(
      ORG,
      'class-summary',
      { branchId: BRANCH, from: '2026-11-30', to: '2026-12-31' } as never,
      viewer,
    );
    expect(t.rows).toEqual([
      {
        section: 'Class 1 › A',
        students: 2,
        workingDays: 4,
        markedDays: 3,
        average: 66.7,
        defaulters: 1,
      },
      {
        section: 'Class 1 › B',
        students: 1,
        workingDays: 4,
        markedDays: 1,
        average: 50,
        defaulters: 1,
      },
    ]);
    const future = await reports.build(
      ORG,
      'class-summary',
      { branchId: BRANCH, from: '2027-01-04', to: '2027-01-05' } as never,
      viewer,
    );
    expect(future.rows).toEqual([]);
  });

  it('reports staff for those who may see staff attendance', async () => {
    const { reports } = setup();
    const t = await reports.build(ORG, 'staff', { branchId: BRANCH } as never, exporter);
    expect(t.rows).toEqual([
      {
        name: 'Lakshmi',
        roles: 'Teacher, Warden',
        present: 1,
        absent: 0,
        late: 0,
        halfDay: 0,
        leave: 0,
        percentage: 100,
      },
    ]);
    await expect(
      reports.build(ORG, 'staff', { branchId: BRANCH } as never, viewer),
    ).rejects.toThrow(ForbiddenException);
  });

  it('checks the place, the rights and the range', async () => {
    const { reports } = setup();
    await expect(reports.build(ORG, 'daily', {} as never, viewer)).rejects.toThrow(
      'Choose a branch or a section',
    );
    await expect(
      reports.build(ORG, 'daily', { branchId: OTHER_BRANCH } as never, viewer),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      reports.build(ORG, 'daily', { branchId: BRANCH, format: 'csv' } as never, viewer),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      reports.build(ORG, 'daily', { branchId: BRANCH, format: 'json' } as never, viewer),
    ).resolves.toBeTruthy();
    await expect(
      reports.build(ORG, 'daily', { branchId: BRANCH, format: 'pdf' } as never, exporter),
    ).resolves.toBeTruthy();
    await expect(
      reports.build(ORG, 'daily', { branchId: BRANCH, date: '3-12-2026' } as never, viewer),
    ).rejects.toThrow('"3-12-2026" is not a date');
    await expect(
      reports.build(
        ORG,
        'defaulters',
        { branchId: BRANCH, from: TODAY, to: '2026-12-01' } as never,
        viewer,
      ),
    ).rejects.toThrow('"from" must be on or before "to"');
    await expect(
      reports.build(
        ORG,
        'defaulters',
        { branchId: BRANCH, from: '2025-01-01', to: TODAY } as never,
        viewer,
      ),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('report-export', () => {
  const table = (
    rows: ReportTable['rows'],
    columns = [
      { key: 'name', label: 'Name' },
      { key: 'n', label: 'N' },
    ],
  ): ReportTable => ({ title: 'Staff attendance', subtitle: 'Main', columns, rows });

  it('gives the rows of one page, or every row without a page', () => {
    const all = table([1, 2, 3, 4, 5].map((n) => ({ name: 'A', n })));
    const numbers = (t: { rows: ReportTable['rows'] }) => t.rows.map((r) => r.n);
    expect(numbers(pageOf(all))).toEqual([1, 2, 3, 4, 5]);
    expect(pageOf(all, 2, 2)).toMatchObject({ total: 5, page: 2, pageSize: 2 });
    expect(numbers(pageOf(all, 2, 2))).toEqual([3, 4]);
    expect(numbers(pageOf(all, 3, 2))).toEqual([5]);
    expect(numbers(pageOf(all, 4, 2))).toEqual([]);
  });

  it('writes CSV with a BOM, quotes and formula-safe cells', () => {
    const csv = toCsv(
      table([
        { name: 'Rao, "Asha"', n: 1 },
        { name: '=SUM(A1)', n: -2 },
        { name: null, n: null },
      ]),
    ).toString('utf8');
    expect(csv).toBe('﻿Name,N\r\n"Rao, ""Asha""",1\r\n\'=SUM(A1),-2\r\n,\r\n');
  });

  it('writes Excel with the title, subtitle and header', async () => {
    const buffer = await exportTable(
      table([
        { name: 'Lakshmi', n: 3 },
        { name: 'X', n: null },
      ]),
      'xlsx',
    );
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(buffer as never);
    const sheet = book.worksheets[0];
    expect(sheet.getRow(1).getCell(1).value).toBe('Staff attendance');
    expect(sheet.getRow(4).values).toEqual([undefined, 'Name', 'N']);
    expect(sheet.getRow(5).values).toEqual([undefined, 'Lakshmi', 3]);
  });

  it('writes PDFs, wide and long ones over pages, and empty ones', async () => {
    const isPdf = (b: Buffer) => b.subarray(0, 4).toString() === '%PDF';
    expect(isPdf(await exportTable(table([]), 'pdf'))).toBe(true);
    const wide = Array.from({ length: 30 }, (_, i) => ({ key: `d${i}`, label: String(i) }));
    const rows = Array.from({ length: 120 }, (_, i) =>
      Object.fromEntries(wide.map((c) => [c.key, i])),
    );
    expect(isPdf(await exportTable(table(rows, wide), 'pdf'))).toBe(true);
    const medium = wide.slice(0, 14);
    expect(isPdf(await exportTable(table([{ d0: null }], medium), 'pdf'))).toBe(true);
    expect((await exportTable(table([]), 'csv')).toString()).toContain('Name,N');
    expect(MIME.xlsx).toContain('spreadsheetml');
  });
});
