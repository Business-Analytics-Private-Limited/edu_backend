/**
 * Unit tests of importing students from a sheet (ADR-0030, ADR-0031): words and dates read
 * from the cells, the same rules as the form, duplicates (admission numbers, Aadhaar, roll
 * numbers, the same person), check-only runs, import records with excluded rows, and the
 * admission-number setting.
 */
import { ForbiddenException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { IdentityClient } from '@app/common/clients/identity.client';
import { academicWorld, CLASS_1, SECTION_A, YEAR } from '@app/common/testing/academic-world';
import { BRANCH, fake, fakePrisma, ORG, OTHER_BRANCH, staff } from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { GuardiansService } from './guardians.service';
import { ImportService } from './import.service';
import { isValidAadhaar } from './student-rules';

const PERMS = [
  'students.student.import',
  'students.student.create',
  'students.settings.update',
  'students.sensitive.view',
];
const admin = staff(PERMS);
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

function aadhaar(start: string) {
  for (let d = 0; d <= 9; d++) if (isValidAadhaar(`${start}${d}`)) return `${start}${d}`;
  throw new Error('no check digit');
}

function setup() {
  const world = academicWorld();
  const db = memoryDb({}, schemaOf('students'));
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  const identity = fake<IdentityClient>();
  identity.userNames.mockResolvedValue(new Map([[admin.id, 'Asha Rao']]) as never);
  const service = new ImportService(
    prisma as never,
    audit,
    new GuardiansService(prisma as never, audit),
    world.tenant,
    identity,
    world.academic,
  );
  return { world, db, audit, identity, service };
}

const row = (extra: Record<string, string> = {}) => ({
  fullName: 'Ravi Teja',
  gender: 'M',
  dateOfBirth: '10/05/2018',
  admissionDate: '2026-06-01',
  ...extra,
});
const sheet = (rows: Record<string, string>[], extra: Record<string, unknown> = {}) =>
  ({
    sectionId: SECTION_A,
    academicYearId: YEAR,
    fileName: 'students.csv',
    rows,
    ...extra,
  }) as never;

describe('ImportService: reading the sheet', () => {
  it('turns words, dates, numbers and parents into a student, and saves the valid rows', async () => {
    const { db, audit, service } = setup();
    const result = await service.importStudents(
      ORG,
      sheet([
        row({
          category: 'bc-a',
          residence: 'Hostel',
          busFacility: 'yes',
          pickupPoint: 'Gate',
          previousBoard: 'state board',
          topRanker: 'active',
          learnerLevel: 'slow learner',
          previousPercentage: '91.5%',
          bloodGroup: 'b +ve',
          phone: '+91 98765 43210',
          fatherName: 'Ram',
          fatherPhone: '9123456780',
          motherName: 'Latha',
          rollNo: '7',
        }),
      ]),
      admin,
    );
    expect(result).toMatchObject({
      dryRun: false,
      total: 1,
      importable: 1,
      imported: 1,
      excludedCount: 0,
      run: { code: 'IMP-0001' },
    });
    expect(db.rows.student[0]).toMatchObject({
      fullName: 'Ravi Teja',
      gender: 'MALE',
      category: 'BC_A',
      residence: 'HOSTELLER',
      busFacility: true,
      previousBoard: 'SSC',
      topRanker: true,
      learnerLevel: 'SLOW',
      previousPercentage: 91.5,
      bloodGroup: 'B+',
      phone: '9876543210',
      dateOfBirth: day('2018-05-10'),
      admissionNo: 'SV260001',
      importRow: 2,
    });
    expect(db.rows.enrolment[0]).toMatchObject({
      classId: SECTION_A,
      rollNo: '7',
      enrolledOn: day('2026-06-01'),
    });
    expect(db.rows.guardian.map((g) => g.fullName)).toEqual(['Ram', 'Latha']);
    expect(db.rows.studentGuardian.map((g) => g.isPrimary)).toEqual([true, false]);
    expect(audit.log.mock.calls.at(-1)![2]).toMatchObject({
      action: 'import',
      details: { import: 'IMP-0001', section: 'Class 1 › A' },
    });
  });

  it('excludes rows with words, dates or numbers it does not understand, saying why', async () => {
    const { service } = setup();
    const result = await service.importStudents(
      ORG,
      sheet(
        [
          row({ gender: 'x', category: 'ZZ' }),
          row({ dateOfBirth: '31/02/2018', admissionDate: '' }),
          row({ previousPercentage: 'ninety', fullName: '' }),
          row({ fatherPhone: '9123456780' }),
          row({ busFacility: 'yes' }),
          { gender: '' } as never,
        ],
        { dryRun: true },
      ),
      admin,
    );
    expect(result).toMatchObject({
      dryRun: true,
      importable: 0,
      imported: 0,
      run: null,
      excludedCount: 6,
    });
    const reasons = result.excluded.map((e) => e.reasons.join(' | '));
    expect(reasons[0]).toContain('gender "x" is not one of');
    expect(reasons[0]).toContain('category "ZZ" is not one of');
    expect(reasons[1]).toContain('dateOfBirth "31/02/2018" is not a date');
    expect(reasons[1]).toContain('admissionDate is empty');
    expect(reasons[2]).toContain('previousPercentage "ninety" is not a number');
    expect(reasons[2]).toContain('fullName is empty');
    expect(reasons[3]).toContain('fatherPhone / fatherOccupation need fatherName');
    expect(reasons[4]).toContain('pickupPoint is required');
    expect(reasons[5]).toContain('gender is empty');
    expect(result.excluded[0]).toMatchObject({
      row: 2,
      fullName: 'Ravi Teja',
      values: { gender: 'x' },
    });
  });

  it('finds duplicates on record and within the sheet', async () => {
    const { db, service } = setup();
    const known = aadhaar('23456789012');
    db.rows.student = [
      {
        id: 'old',
        organizationId: ORG,
        branchId: BRANCH,
        admissionNo: 'SV250001',
        fullName: 'Old One',
        dateOfBirth: day('2017-01-01'),
        aadhaar: known,
        phone: '9000000001',
        alternatePhone: null,
        status: 'ACTIVE',
      },
    ];
    db.rows.enrolment = [
      { studentId: 'old', academicYearId: YEAR, classId: SECTION_A, rollNo: '1', status: 'ACTIVE' },
    ];
    const other = aadhaar('34567890123');
    const result = await service.importStudents(
      ORG,
      sheet(
        [
          row({ aadhaar: known }),
          row({ fullName: 'Old  one', dateOfBirth: '2017-01-01', phone: '9000000001' }),
          row({ fullName: 'Anil', rollNo: '1' }),
          row({ fullName: 'Sita', rollNo: '5', aadhaar: other }),
          row({ fullName: 'Gita', rollNo: '5', aadhaar: other }),
          row({ fullName: 'Sita', phone: '9111111111' }),
          row({ fullName: 'Hari', rollNo: '123456789012345678901' }),
        ],
        { dryRun: true },
      ),
      admin,
    );
    const reasons = result.excluded.map((e) => [e.row, e.reasons.join(' | ')]);
    expect(reasons).toEqual([
      [2, expect.stringContaining('already used by student SV250001')],
      [
        3,
        expect.stringContaining(
          'the same student (name, date of birth, phone) as student SV250001',
        ),
      ],
      [4, expect.stringContaining('roll number 1 is already used in this section')],
      [6, expect.stringMatching(/Aadhaar number is also in row 5.*roll number 5 is also in row 5/)],
      [7, expect.stringContaining('as row 5')],
      [8, expect.stringContaining('rollNo must be at most 20 characters')],
    ]);
    expect(result.importable).toBe(1);
  });

  it('needs typed admission numbers, once each, when numbering is manual', async () => {
    const { world, db, service } = setup();
    world.organization.admissionNumbering = 'MANUAL';
    db.rows.student = [
      { organizationId: ORG, admissionNo: 'A-1', fullName: 'X', dateOfBirth: day('2010-01-01') },
    ];
    const result = await service.importStudents(
      ORG,
      sheet([
        row({ fullName: 'One' }),
        row({ fullName: 'Two', admissionNo: 'A-1' }),
        row({ fullName: 'Three', admissionNo: 'A 2' }),
        row({ fullName: 'Four', admissionNo: 'A-4' }),
        row({ fullName: 'Five', admissionNo: 'A-4' }),
      ]),
      admin,
    );
    expect(result.excluded.map((e) => e.reasons[0])).toEqual([
      'admissionNo is empty (this organization types admission numbers)',
      'admission number A-1 is already used',
      'admissionNo may only contain letters, digits, /, _ and - (30 at most)',
      'admission number A-4 is also in row 5',
    ]);
    expect(db.rows.student.at(-1)).toMatchObject({ fullName: 'Four', admissionNo: 'A-4' });
  });

  it('masks sensitive values of excluded rows without the permission', async () => {
    const { service } = setup();
    const user = staff(['students.student.import', 'students.student.create']);
    const result = await service.importStudents(
      ORG,
      sheet([row({ gender: '?', aadhaar: '234567890123', medicalCondition: 'Asthma' })], {
        dryRun: true,
      }),
      user,
    );
    expect(result.excluded[0].values).toMatchObject({
      aadhaar: 'XXXX-XXXX-0123',
      medicalCondition: '',
    });
  });

  it('refuses a class above sections, and a branch out of reach', async () => {
    const { service } = setup();
    await expect(
      service.importStudents(ORG, sheet([row()], { sectionId: CLASS_1 }), admin),
    ).rejects.toThrow('Choose a section');
    await expect(
      service.importStudents(ORG, sheet([row()]), staff(PERMS, { branchId: OTHER_BRANCH })),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('ImportService: import records', () => {
  it('lists the imports with names, and shows one with what its students still miss', async () => {
    const { service } = setup();
    const { run } = await service.importStudents(
      ORG,
      sheet([
        row({ fatherName: 'Ram' }),
        row({ fullName: 'Anil', phone: '9876543210' }),
        row({ gender: '?' }),
      ]),
      admin,
    );
    const list = await service.listRuns(ORG, { page: 1, pageSize: 20 } as never, admin);
    expect(list.items).toMatchObject([
      {
        code: 'IMP-0001',
        section: 'Class 1 › A',
        branchName: 'Main',
        academicYearName: '2026-27',
        importedByName: 'Asha Rao',
        importedCount: 2,
        excludedCount: 1,
      },
    ]);
    expect(
      (
        await service.listRuns(
          ORG,
          { page: 1, pageSize: 20 } as never,
          staff(PERMS, { branchId: OTHER_BRANCH }),
        )
      ).items,
    ).toEqual([]);
    const one = await service.getRun(ORG, run!.id, admin);
    expect(one.students.map((s) => [s.fullName, s.missing])).toEqual([
      ['Ravi Teja', ['phone', 'email', 'address', 'aadhaar']],
      ['Anil', ['email', 'address', 'aadhaar', 'parent / guardian']],
    ]);
    expect(one.excludedRows).toHaveLength(1);
    await expect(service.getRun(ORG, 'nope', admin)).rejects.toThrow('Import not found');
  });

  it('numbers imports one after another', async () => {
    const { service } = setup();
    await service.importStudents(ORG, sheet([row()]), admin);
    const second = await service.importStudents(ORG, sheet([row({ fullName: 'Anil' })]), admin);
    expect(second.run!.code).toBe('IMP-0002');
  });
});

describe('ImportService: admission numbering', () => {
  it('sets automatic numbers with a pattern, showing an example', async () => {
    const { world, audit, service } = setup();
    world.tenant.updateSettings.mockResolvedValue({
      ...world.organization,
      admissionNumbering: 'AUTOMATIC',
    } as never);
    const answer = await service.setNumbering(
      ORG,
      { mode: 'AUTOMATIC', pattern: ' {CODE}-{SEQ:3} ' },
      admin,
    );
    expect(answer).toEqual({ mode: 'AUTOMATIC', pattern: '{CODE}-{SEQ:3}', example: 'SV-001' });
    expect(audit.log.mock.calls[0][2].details).toMatchObject({
      after: { mode: 'AUTOMATIC', pattern: '{CODE}-{SEQ:3}' },
    });
  });

  it('sets manual numbers, and refuses a missing or bad pattern', async () => {
    const { world, service } = setup();
    world.tenant.updateSettings.mockResolvedValue({
      ...world.organization,
      admissionNumbering: 'MANUAL',
    } as never);
    expect(await service.setNumbering(ORG, { mode: 'MANUAL' }, admin)).toEqual({
      mode: 'MANUAL',
      pattern: null,
      example: null,
    });
    expect(() => service.setNumbering(ORG, { mode: 'AUTOMATIC', pattern: ' ' }, admin)).toThrow(
      'need a pattern',
    );
    expect(() => service.setNumbering(ORG, { mode: 'AUTOMATIC', pattern: '{X}' }, admin)).toThrow(
      'A pattern may contain',
    );
    expect(() =>
      service.setNumbering(ORG, { mode: 'MANUAL' }, staff(PERMS, { branchId: BRANCH })),
    ).toThrow(ForbiddenException);
  });
});
