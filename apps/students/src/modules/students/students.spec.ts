/**
 * Unit tests of students (ADR-0020, ADR-0030, ADR-0031) on an in-memory database: admission
 * with numbers, sections and guardians; who sees whom; editing with the cross-field rules and
 * sensitive details; leaving, re-admission, section and branch changes with their placement
 * periods; deleting a mistake; and guardians shared by siblings.
 */
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { AttendanceClient } from '@app/common/clients/attendance.client';
import type { FilesClient } from '@app/common/clients/files.client';
import type { IdentityClient } from '@app/common/clients/identity.client';
import {
  academicWorld,
  CLASS_1,
  NEXT_YEAR,
  OTHER_SECTION,
  SECTION_2A,
  SECTION_A,
  SECTION_B,
  YEAR,
} from '@app/common/testing/academic-world';
import { BRANCH, fake, fakePrisma, ORG, OTHER_BRANCH, staff } from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { admissionNumberFor, checkPattern, render } from './admission-numbers';
import { GuardiansService } from './guardians.service';
import { dayBefore, effectiveDay, rollHolder } from './placement';
import {
  checkStudentRules,
  cleanAadhaar,
  cleanPhone,
  isValidAadhaar,
  maskAadhaar,
  squash,
} from './student-rules';
import { StudentsService } from './students.service';

const ALL = [
  'students.student.view',
  'students.student.create',
  'students.student.update',
  'students.student.delete',
  'students.enrolment.transfer',
  'students.sensitive.view',
];
const admin = staff(ALL);
const mainAdmin = staff(ALL, { branchId: BRANCH });
const northAdmin = staff(ALL, { branchId: OTHER_BRANCH });
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** A valid Aadhaar number: eleven digits and the right check digit. */
function aadhaar(start = '23456789012') {
  for (let d = 0; d <= 9; d++) if (isValidAadhaar(`${start}${d}`)) return `${start}${d}`;
  throw new Error('no check digit');
}

function setup(world = academicWorld()) {
  const db = memoryDb({}, schemaOf('students'));
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  const files = fake<FilesClient>();
  const attendance = fake<AttendanceClient>();
  attendance.studentRecordCount.mockResolvedValue(0 as never);
  const identity = fake<IdentityClient>();
  identity.portalLogins.mockResolvedValue([] as never);
  identity.deactivatePortalLogins.mockResolvedValue(0 as never);
  const guardians = new GuardiansService(prisma as never, audit);
  const service = new StudentsService(
    prisma as never,
    audit,
    guardians,
    files,
    attendance,
    world.tenant,
    identity,
    world.academic,
  );
  return { db, prisma, audit, files, attendance, identity, guardians, service, world };
}

const ravi = {
  branchId: BRANCH,
  fullName: 'Ravi Teja',
  dateOfBirth: '2018-05-10',
  gender: 'MALE',
  admissionDate: '2026-06-01',
} as const;

async function admitted(env = setup(), extra: Record<string, unknown> = {}) {
  const student = await env.service.admit(
    ORG,
    {
      ...ravi,
      enrolment: { academicYearId: YEAR, classId: SECTION_A, rollNo: '1' },
      ...extra,
    } as never,
    admin,
  );
  return { ...env, student };
}

describe('student-rules', () => {
  it('cleans phone numbers and Aadhaar numbers', () => {
    expect(cleanPhone('+91 98765-43210')).toBe('9876543210');
    expect(cleanPhone('098765 43210')).toBe('9876543210');
    expect(cleanPhone(' 12345 ')).toBe('12345');
    expect(cleanPhone(7)).toBe(7);
    expect(cleanAadhaar('2345 6789-0123')).toBe('234567890123');
    expect(cleanAadhaar(5)).toBe(5);
  });

  it('checks the Aadhaar check digit and masks it', () => {
    const good = aadhaar();
    expect(isValidAadhaar(good)).toBe(true);
    expect(isValidAadhaar(good.slice(0, 11) + ((Number(good[11]) + 1) % 10))).toBe(false);
    expect(isValidAadhaar('123456789012')).toBe(false);
    expect(maskAadhaar(good)).toBe(`XXXX-XXXX-${good.slice(-4)}`);
    expect(maskAadhaar(null)).toBeNull();
  });

  it('checks the age at admission and the pickup point', () => {
    expect(checkStudentRules({ dateOfBirth: '2018-05-10', admissionDate: '2026-06-01' })).toEqual(
      [],
    );
    expect(checkStudentRules({ dateOfBirth: '2026-06-01', admissionDate: '2026-06-01' })).toEqual([
      'dateOfBirth must be before the admission date',
    ]);
    expect(
      checkStudentRules({ dateOfBirth: '2024-06-02', admissionDate: '2026-06-01' })[0],
    ).toContain('(is 1)');
    expect(
      checkStudentRules({ dateOfBirth: '1990-01-01', admissionDate: '2026-06-01' })[0],
    ).toContain('3 to 30');
    expect(checkStudentRules({ busFacility: true, pickupPoint: ' ' })).toEqual([
      'pickupPoint is required when the student uses the bus',
    ]);
    expect(squash('bc-a')).toBe('BCA');
  });
});

describe('admission numbers', () => {
  it('checks patterns', () => {
    expect(() => checkPattern('{CODE}{YY}{SEQ:4}')).not.toThrow();
    expect(() => checkPattern('{CODE}#{SEQ:4}')).toThrow('A pattern may contain');
    expect(() => checkPattern('{CODE}{YY}')).toThrow('exactly one running number');
    expect(() => checkPattern('{SEQ:2}{SEQ:3}')).toThrow('exactly one running number');
  });

  it('renders every part', () => {
    expect(
      render('{CODE}/{BRANCH}/{YYYY}/{YY}/{SEQ:4}', { code: 'SV', branch: 'MAIN', year: 2026 }, 7),
    ).toBe('SV/MAIN/2026/26/0007');
  });

  it('counts per year and per branch, skipping numbers already taken', async () => {
    const db = memoryDb(
      { student: [{ organizationId: ORG, admissionNo: 'SV260001' }] },
      schemaOf('students'),
    );
    const org = {
      organizationId: ORG,
      code: 'SV',
      admissionNumbering: 'AUTOMATIC' as const,
      admissionNoPattern: '{CODE}{YY}{SEQ:4}',
    };
    const main = { id: BRANCH, code: 'MAIN' };
    expect(await admissionNumberFor(db as never, org, main, day('2026-06-01'), 'typed')).toBe(
      'SV260002',
    );
    expect(await admissionNumberFor(db as never, org, main, day('2027-06-01'), undefined)).toBe(
      'SV270001',
    );
    const perBranch = { ...org, admissionNoPattern: '{BRANCH}-{SEQ:2}' };
    expect(
      await admissionNumberFor(db as never, perBranch, main, day('2026-06-01'), undefined),
    ).toBe('MAIN-01');
    expect(
      await admissionNumberFor(
        db as never,
        perBranch,
        { id: OTHER_BRANCH, code: 'N' },
        day('2026-06-01'),
        undefined,
      ),
    ).toBe('N-01');
    expect(db.rows.admissionSequence.map((s) => [s.scope, s.period])).toEqual([
      ['', '2026'],
      ['', '2027'],
      [BRANCH, ''],
      [OTHER_BRANCH, ''],
    ]);
  });

  it('uses the typed number when numbering is manual, and needs a pattern when automatic', async () => {
    const db = memoryDb({}, schemaOf('students'));
    const manual = {
      organizationId: ORG,
      code: 'SV',
      admissionNumbering: 'MANUAL' as const,
      admissionNoPattern: null,
    };
    expect(
      await admissionNumberFor(
        db as never,
        manual,
        { id: BRANCH, code: 'M' },
        day('2026-06-01'),
        'A-1',
      ),
    ).toBe('A-1');
    await expect(
      admissionNumberFor(
        db as never,
        manual,
        { id: BRANCH, code: 'M' },
        day('2026-06-01'),
        undefined,
      ),
    ).rejects.toThrow('Enter the admission number');
    await expect(
      admissionNumberFor(
        db as never,
        { ...manual, admissionNumbering: 'AUTOMATIC' },
        { id: BRANCH, code: 'M' },
        day('2026-06-01'),
        undefined,
      ),
    ).rejects.toThrow('need a pattern');
  });
});

describe('placement helpers', () => {
  it('reads days and the day before', () => {
    expect(effectiveDay('2026-06-10')).toEqual(day('2026-06-10'));
    expect(() => effectiveDay('2026-06-01', day('2026-06-10'))).toThrow('on or after 2026-06-10');
    expect(dayBefore(day('2026-03-01'))).toEqual(day('2026-02-28'));
  });

  it('says who holds a roll number in a section, if anyone', async () => {
    const { db } = await admitted();
    expect(await rollHolder(db as never, YEAR, SECTION_A, '1')).toBe('Ravi Teja');
    expect(await rollHolder(db as never, YEAR, SECTION_A, '2')).toBeNull();
    expect(await rollHolder(db as never, YEAR, SECTION_A, null)).toBeNull();
    expect(
      await rollHolder(db as never, YEAR, SECTION_A, '1', db.rows.enrolment[0].id as string),
    ).toBeNull();
  });
});

describe('StudentsService: admission', () => {
  it('admits a student with the next number, a section, a guardian and the audit entry', async () => {
    const env = setup();
    const student = await env.service.admit(
      ORG,
      {
        ...ravi,
        enrolment: { academicYearId: YEAR, classId: SECTION_A, rollNo: '1' },
        guardians: [{ fullName: 'Latha', relation: 'MOTHER', phone: '9876543210' }],
      } as never,
      mainAdmin,
    );
    expect(student).toMatchObject({
      admissionNo: 'SV260001',
      status: 'ACTIVE',
      branch: { name: 'Main' },
    });
    expect(student.enrolments).toMatchObject([
      { section: 'Class 1 › A', academicYear: { name: '2026-27' }, rollNo: '1' },
    ]);
    expect(student.guardians).toMatchObject([
      { isPrimary: true, guardian: { fullName: 'Latha', login: null } },
    ]);
    expect(env.db.rows.studentStatusChange).toMatchObject([
      { toStatus: 'ACTIVE', reason: 'Admission' },
    ]);
    expect(env.audit.log.mock.calls[0][2]).toMatchObject({ action: 'admit', branchId: BRANCH });
  });

  it('refuses another branch, a closed branch, and a taken roll number', async () => {
    const env = await admitted();
    await expect(env.service.admit(ORG, ravi as never, northAdmin)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      env.service.admit(
        ORG,
        { ...ravi, enrolment: { academicYearId: YEAR, classId: SECTION_A, rollNo: '1' } } as never,
        admin,
      ),
    ).rejects.toThrow('Roll number 1 is already used in this section by Ravi Teja');
    env.world.branches[0].status = 'INACTIVE';
    await expect(env.service.admit(ORG, ravi as never, admin)).rejects.toThrow(
      'Branch Main is inactive',
    );
  });

  it('refuses the cross-field rules, a taken Aadhaar and a taken typed number', async () => {
    const number = aadhaar();
    const env = await admitted(setup(), { aadhaar: number });
    await expect(
      env.service.admit(ORG, { ...ravi, dateOfBirth: '2026-01-01' } as never, admin),
    ).rejects.toThrow();
    await expect(
      env.service.admit(ORG, { ...ravi, aadhaar: number } as never, admin),
    ).rejects.toThrow('already used by student SV260001');
    env.world.organization.admissionNumbering = 'MANUAL';
    await expect(
      env.service.admit(ORG, { ...ravi, admissionNo: 'SV260001' } as never, admin),
    ).rejects.toThrow(ConflictException);
  });

  it('places only in an open year, in a section of the branch that is in use', async () => {
    const env = setup();
    const admit = (enrolment: object) =>
      env.service.admit(ORG, { ...ravi, enrolment } as never, admin);
    await expect(admit({ academicYearId: 'nope', classId: SECTION_A })).rejects.toThrow(
      "one of the organization's",
    );
    env.world.years[1].status = 'CLOSED';
    await expect(admit({ academicYearId: NEXT_YEAR, classId: SECTION_A })).rejects.toThrow(
      'That academic year is closed',
    );
    await expect(admit({ academicYearId: YEAR, classId: CLASS_1 })).rejects.toThrow(
      'Students are placed in a section',
    );
    await expect(admit({ academicYearId: YEAR, classId: OTHER_SECTION })).rejects.toThrow(
      "one of the branch's sections",
    );
    env.world.classes.find((c) => c.id === SECTION_B)!.isActive = false;
    await expect(admit({ academicYearId: YEAR, classId: SECTION_B })).rejects.toThrow(
      'B is not in use',
    );
  });
});

describe('StudentsService: lists and profiles', () => {
  it('lists current students with their placement, and only their branch for a branch admin', async () => {
    const env = await admitted();
    await env.service.admit(
      ORG,
      { ...ravi, branchId: OTHER_BRANCH, fullName: 'Anil' } as never,
      admin,
    );
    const all = await env.service.list(ORG, { page: 1, pageSize: 20 } as never, admin);
    expect(all.items.map((s) => s.fullName)).toEqual(['Anil', 'Ravi Teja']);
    expect(all.items[1].placement).toMatchObject({
      section: 'Class 1 › A',
      academicYear: { name: '2026-27' },
    });
    expect(all.items[0].placement).toBeNull();
    const mine = await env.service.list(ORG, { page: 1, pageSize: 20 } as never, mainAdmin);
    expect(mine.items.map((s) => s.fullName)).toEqual(['Ravi Teja']);
  });

  it('filters by class (anything below it), year, search, status and top rankers', async () => {
    const env = await admitted();
    const list = (q: object) =>
      env.service.list(ORG, { page: 1, pageSize: 20, ...q } as never, admin).then((p) => p.total);
    expect(await list({ classId: CLASS_1, academicYearId: YEAR })).toBe(1);
    expect(await list({ classId: SECTION_2A })).toBe(0);
    expect(await list({ search: 'teja' })).toBe(1);
    expect(await list({ search: 'SV26' })).toBe(1);
    expect(await list({ show: 'outgoing' })).toBe(0);
    expect(
      await list({ show: 'all', status: 'ACTIVE', topRanker: 'false', branchId: BRANCH }),
    ).toBe(1);
    expect(await list({ learnerLevel: 'EXPERT' })).toBe(0);
  });

  it("hides another branch's student, and masks sensitive details without the permission", async () => {
    const number = aadhaar();
    const env = await admitted(setup(), { aadhaar: number, medicalCondition: 'Asthma' });
    await expect(env.service.get(ORG, env.student.id, northAdmin)).rejects.toThrow(
      'Student not found',
    );
    const plain = await env.service.get(ORG, env.student.id, staff(['students.student.view']));
    expect(plain).toMatchObject({
      aadhaar: `XXXX-XXXX-${number.slice(-4)}`,
      medicalCondition: null,
      sensitiveVisible: false,
    });
    expect(await env.service.get(ORG, env.student.id, admin)).toMatchObject({
      aadhaar: number,
      sensitiveVisible: true,
    });
  });

  it('shows portal logins and the import a student came from', async () => {
    const env = await admitted();
    env.db.rows.importRun = [{ id: 'run1', number: 7 }];
    env.db.rows.student[0].importRunId = 'run1';
    env.db.rows.student[0].importRow = 4;
    env.identity.portalLogins.mockResolvedValue([
      { id: 'l1', studentId: env.student.id, email: 'r@x.in', status: 'ACTIVE' },
    ] as never);
    const profile = await env.service.get(ORG, env.student.id, admin);
    expect(profile.login).toEqual({ id: 'l1', email: 'r@x.in', status: 'ACTIVE' });
    expect(profile.importedFrom).toEqual({ id: 'run1', code: 'IMP-0007', row: 4 });
  });
});

describe('StudentsService: changes', () => {
  it('edits details, keeping sensitive values out of the audit log', async () => {
    const env = await admitted();
    const number = aadhaar('34567890123');
    await env.service.update(
      ORG,
      env.student.id,
      { fullName: 'Ravi T', aadhaar: number, dateOfBirth: '2018-01-01' } as never,
      admin,
    );
    expect(env.db.rows.student[0]).toMatchObject({
      fullName: 'Ravi T',
      aadhaar: number,
      dateOfBirth: day('2018-01-01'),
    });
    expect(env.audit.log.mock.calls.at(-1)![2].details).toMatchObject({
      fullName: 'Ravi T',
      aadhaar: '(changed)',
    });
  });

  it('refuses a bus without a pickup point, a taken admission number or Aadhaar', async () => {
    const env = await admitted();
    const other = await env.service.admit(
      ORG,
      { ...ravi, fullName: 'Anil', aadhaar: aadhaar() } as never,
      admin,
    );
    await expect(
      env.service.update(ORG, env.student.id, { busFacility: true } as never, admin),
    ).rejects.toThrow();
    await expect(
      env.service.update(ORG, env.student.id, { admissionNo: other.admissionNo } as never, admin),
    ).rejects.toThrow(ConflictException);
    await expect(
      env.service.update(ORG, env.student.id, { aadhaar: aadhaar() } as never, admin),
    ).rejects.toThrow(ConflictException);
    await expect(
      env.service.update(
        ORG,
        env.student.id,
        { fullName: 'x' } as never,
        staff(['students.student.view']),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('lets a student leave: the placement ends, logins close, and they can come back', async () => {
    const env = await admitted();
    env.identity.deactivatePortalLogins.mockResolvedValue(1 as never);
    const left = await env.service.leave(
      ORG,
      env.student.id,
      { status: 'TRANSFERRED', effectiveOn: '2026-10-01', reason: 'Moved' } as never,
      admin,
    );
    expect(left.status).toBe('TRANSFERRED');
    expect(env.db.rows.enrolment[0]).toMatchObject({ status: 'LEFT', endedOn: day('2026-10-01') });
    expect(env.audit.log.mock.calls.at(-1)![2].details).toMatchObject({ portalLoginsClosed: 1 });
    await expect(
      env.service.leave(
        ORG,
        env.student.id,
        { status: 'DISCONTINUED', effectiveOn: '2026-10-02' } as never,
        admin,
      ),
    ).rejects.toThrow('already left');
    const back = await env.service.readmit(
      ORG,
      env.student.id,
      { effectiveOn: '2027-06-01' } as never,
      admin,
    );
    expect(back.status).toBe('ACTIVE');
    expect(env.db.rows.studentStatusChange.at(-1)).toMatchObject({
      fromStatus: 'TRANSFERRED',
      reason: 'Re-admitted',
    });
    await expect(
      env.service.readmit(ORG, env.student.id, { effectiveOn: '2027-06-02' } as never, admin),
    ).rejects.toThrow('already a current student');
  });

  it('completes a placement when the student finishes, and refuses a day before the placement', async () => {
    const env = await admitted();
    await expect(
      env.service.leave(
        ORG,
        env.student.id,
        { status: 'COMPLETED', effectiveOn: '2026-05-01' } as never,
        admin,
      ),
    ).rejects.toThrow();
    env.db.rows.enrolment[0].enrolledOn = day('2026-07-01');
    await expect(
      env.service.leave(
        ORG,
        env.student.id,
        { status: 'COMPLETED', effectiveOn: '2026-06-15' } as never,
        admin,
      ),
    ).rejects.toThrow('in their section since 2026-07-01');
    await env.service.leave(
      ORG,
      env.student.id,
      { status: 'COMPLETED', effectiveOn: '2027-03-31' } as never,
      admin,
    );
    expect(env.db.rows.enrolment[0].status).toBe('COMPLETED');
  });

  it('closes the logins of a parent with no other current child, only', async () => {
    const env = await admitted(setup(), { guardians: [{ fullName: 'Latha', relation: 'MOTHER' }] });
    const latha = env.db.rows.guardian[0].id as string;
    const sibling = await env.service.admit(
      ORG,
      {
        ...ravi,
        fullName: 'Sita',
        guardians: [{ existingGuardianId: latha, relation: 'MOTHER' }],
      } as never,
      admin,
    );
    await env.service.leave(
      ORG,
      env.student.id,
      { status: 'DISCONTINUED', effectiveOn: '2026-09-01' } as never,
      admin,
    );
    expect(env.identity.deactivatePortalLogins).toHaveBeenLastCalledWith(ORG, {
      studentIds: [env.student.id],
      guardianIds: [],
    });
    await env.service.leave(
      ORG,
      sibling.id,
      { status: 'DISCONTINUED', effectiveOn: '2026-09-01' } as never,
      admin,
    );
    expect(env.identity.deactivatePortalLogins).toHaveBeenLastCalledWith(ORG, {
      studentIds: [sibling.id],
      guardianIds: [latha],
    });
  });

  it('moves a student to another section from a day, ending the old placement the day before', async () => {
    const env = await admitted();
    const moved = await env.service.changeSection(
      ORG,
      env.student.id,
      { classId: SECTION_B, effectiveOn: '2026-08-01', rollNo: '9', reason: 'Request' } as never,
      mainAdmin,
    );
    expect(moved.enrolments.map((e) => [e.section, e.status])).toEqual([
      ['Class 1 › B', 'ACTIVE'],
      ['Class 1 › A', 'MOVED'],
    ]);
    expect(env.db.rows.enrolment[0].endedOn).toEqual(day('2026-07-31'));
    expect(env.audit.log.mock.calls.at(-1)![2].details).toMatchObject({
      from: 'Class 1 › A',
      to: 'Class 1 › B',
    });
  });

  it('corrects the placement instead on its own first day', async () => {
    const env = await admitted();
    await env.service.changeSection(
      ORG,
      env.student.id,
      { classId: SECTION_B, effectiveOn: '2026-06-01' } as never,
      admin,
    );
    expect(env.db.rows.enrolment).toHaveLength(1);
    expect(env.db.rows.enrolment[0]).toMatchObject({
      classId: SECTION_B,
      status: 'ACTIVE',
      rollNo: null,
    });
  });

  it('refuses a section change to the same section, without a section, or for an outgoing student', async () => {
    const env = await admitted();
    const change = (classId: string) =>
      env.service.changeSection(
        ORG,
        env.student.id,
        { classId, effectiveOn: '2026-08-01' } as never,
        admin,
      );
    await expect(change(SECTION_A)).rejects.toThrow('already in this section');
    await expect(change(OTHER_SECTION)).rejects.toThrow("one of the branch's sections");
    env.db.rows.enrolment = [];
    await expect(change(SECTION_B)).rejects.toThrow('has no current section');
    env.db.rows.student[0].status = 'DISCONTINUED';
    await expect(change(SECTION_B)).rejects.toThrow('Only a current student can change section');
  });

  it('moves a student to another branch with the permission at both, logged at both', async () => {
    const env = await admitted();
    const dto = {
      branchId: OTHER_BRANCH,
      classId: OTHER_SECTION,
      effectiveOn: '2026-09-01',
    } as never;
    await expect(env.service.changeBranch(ORG, env.student.id, dto, mainAdmin)).rejects.toThrow(
      ForbiddenException,
    );
    const moved = await env.service.changeBranch(ORG, env.student.id, dto, admin);
    expect(moved.branch).toMatchObject({ id: OTHER_BRANCH, name: 'North' });
    expect(env.audit.log.mock.calls.slice(-2).map((c) => c[2].branchId)).toEqual([
      BRANCH,
      OTHER_BRANCH,
    ]);
    await expect(env.service.changeBranch(ORG, env.student.id, dto, admin)).rejects.toThrow(
      'already at this branch',
    );
  });

  it('refuses a branch change for an outgoing student, or to a branch that is not there', async () => {
    const env = await admitted();
    await expect(
      env.service.changeBranch(
        ORG,
        env.student.id,
        { branchId: 'nope', classId: OTHER_SECTION, effectiveOn: '2026-09-01' } as never,
        admin,
      ),
    ).rejects.toThrow(NotFoundException);
    env.db.rows.student[0].status = 'TRANSFERRED';
    await expect(
      env.service.changeBranch(
        ORG,
        env.student.id,
        { branchId: OTHER_BRANCH, classId: OTHER_SECTION, effectiveOn: '2026-09-01' } as never,
        admin,
      ),
    ).rejects.toThrow('Only a current student can change branch');
  });

  it('deletes a mistake with its guardians, documents and logins, but not one with attendance', async () => {
    const env = await admitted(setup(), { guardians: [{ fullName: 'Latha', relation: 'MOTHER' }] });
    env.db.rows.studentDocument = [{ studentId: env.student.id, fileId: 'f1' }];
    env.attendance.studentRecordCount.mockResolvedValueOnce(3 as never);
    await expect(env.service.delete(ORG, env.student.id, admin)).rejects.toThrow(
      'has attendance on record',
    );
    // The database cascades the links; the memory database is told so here.
    env.db.student.delete.mockImplementationOnce(async () => {
      env.db.rows.studentGuardian = [];
      env.db.rows.student = [];
    });
    expect(await env.service.delete(ORG, env.student.id, admin)).toEqual({ deleted: true });
    expect(env.db.rows.guardian).toEqual([]);
    expect(env.db.rows.outboxEvent).toMatchObject([{ name: 'portal.logins.remove' }]);
    expect(env.files.remove).toHaveBeenCalledWith(['f1'], admin);
  });
});

describe('GuardiansService', () => {
  it('finds guardians by phone with the children the user may see', async () => {
    const env = await admitted(setup(), {
      guardians: [{ fullName: 'Latha', relation: 'MOTHER', phone: '9876543210' }],
    });
    expect(await env.guardians.search(ORG, '98765', admin)).toMatchObject([
      { fullName: 'Latha', students: [{ student: { fullName: 'Ravi Teja' } }] },
    ]);
    expect(await env.guardians.search(ORG, '98765', northAdmin)).toEqual([]);
  });

  it('adds a guardian, the first as primary, and refuses a second link or a nameless new one', async () => {
    const env = await admitted();
    const link = await env.guardians.add(
      ORG,
      env.student.id,
      { fullName: 'Latha', relation: 'MOTHER' } as never,
      admin,
    );
    expect(link).toMatchObject({ isPrimary: true, guardian: { fullName: 'Latha' } });
    const dad = await env.guardians.add(
      ORG,
      env.student.id,
      { fullName: 'Ram', relation: 'FATHER', isPrimary: true } as never,
      admin,
    );
    expect(env.db.rows.studentGuardian.map((g) => g.isPrimary)).toEqual([false, true]);
    await expect(
      env.guardians.add(
        ORG,
        env.student.id,
        { existingGuardianId: dad.guardianId, relation: 'FATHER' } as never,
        admin,
      ),
    ).rejects.toThrow('already linked');
    await expect(
      env.guardians.add(
        ORG,
        env.student.id,
        { existingGuardianId: 'nope', relation: 'FATHER' } as never,
        admin,
      ),
    ).rejects.toThrow('Guardian not found');
    await expect(
      env.guardians.add(ORG, env.student.id, { relation: 'FATHER' } as never, admin),
    ).rejects.toThrow('needs a name');
    await expect(
      env.guardians.add(
        ORG,
        env.student.id,
        { fullName: 'x', relation: 'FATHER' } as never,
        northAdmin,
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it("updates a guardian's details and makes them primary", async () => {
    const env = await admitted(setup(), {
      guardians: [
        { fullName: 'Latha', relation: 'MOTHER' },
        { fullName: 'Ram', relation: 'FATHER' },
      ],
    });
    const ram = env.db.rows.guardian[1].id as string;
    const updated = await env.guardians.update(
      ORG,
      env.student.id,
      ram,
      { phone: '9123456780', isPrimary: true } as never,
      admin,
    );
    expect(updated).toMatchObject({ isPrimary: true, guardian: { phone: '9123456780' } });
    expect(env.db.rows.studentGuardian.map((g) => g.isPrimary)).toEqual([false, true]);
    await env.guardians.update(ORG, env.student.id, ram, { relation: 'GUARDIAN' } as never, admin);
    await expect(
      env.guardians.update(ORG, env.student.id, 'nope', {} as never, admin),
    ).rejects.toThrow('not linked to the student');
  });

  it('removes a link, and the guardian with their login once no child is left', async () => {
    const env = await admitted(setup(), { guardians: [{ fullName: 'Latha', relation: 'MOTHER' }] });
    const latha = env.db.rows.guardian[0].id as string;
    expect(await env.guardians.remove(ORG, env.student.id, latha, admin)).toEqual({
      removed: true,
    });
    expect(env.db.rows.guardian).toEqual([]);
    expect(env.db.rows.outboxEvent[0].payload).toMatchObject({
      studentIds: [],
      guardianIds: [latha],
    });
  });

  it('keeps a guardian who still has another child, and sends no event', async () => {
    const env = await admitted(setup(), { guardians: [{ fullName: 'Latha', relation: 'MOTHER' }] });
    const latha = env.db.rows.guardian[0].id as string;
    await env.service.admit(
      ORG,
      {
        ...ravi,
        fullName: 'Sita',
        guardians: [{ existingGuardianId: latha, relation: 'MOTHER' }],
      } as never,
      admin,
    );
    await env.guardians.remove(ORG, env.student.id, latha, admin);
    expect(env.db.rows.guardian).toHaveLength(1);
    expect(env.db.rows.outboxEvent ?? []).toEqual([]);
  });
});
