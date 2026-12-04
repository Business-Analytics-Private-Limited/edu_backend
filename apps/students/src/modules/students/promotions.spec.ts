/**
 * Unit tests of placing students in a section and promoting them to the next year (ADR-0030,
 * ADR-0034): suggestions along the progression, whole sections or chosen students, completing
 * the final year, roll numbers, and undo.
 */
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { IdentityClient } from '@app/common/clients/identity.client';
import {
  academicWorld,
  CLASS_2,
  NEXT_YEAR,
  SECTION_2A,
  SECTION_A,
  SECTION_B,
  YEAR,
} from '@app/common/testing/academic-world';
import { BRANCH, fake, fakePrisma, ORG, OTHER_BRANCH, staff } from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { EnrolmentsService } from './enrolments.service';
import { PromotionsService } from './promotions.service';

const PERMS = ['students.student.view', 'students.student.update', 'students.enrolment.promote'];
const admin = staff(PERMS);
const northAdmin = staff(PERMS, { branchId: OTHER_BRANCH });
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

function setup() {
  const world = academicWorld();
  // Class 2 has a section with the same code as Class 1's A: promotion suggests it.
  world.classes.find((c) => c.id === SECTION_2A)!.code = 'A';
  const db = memoryDb({}, schemaOf('students'));
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  const identity = fake<IdentityClient>();
  identity.deactivatePortalLogins.mockResolvedValue(0 as never);
  const enrolments = new EnrolmentsService(prisma as never, audit, world.tenant, world.academic);
  const promotions = new PromotionsService(
    prisma as never,
    audit,
    world.tenant,
    identity,
    world.academic,
  );
  let n = 0;
  /** A current student at BRANCH, in `classId` this year when given. */
  const student = (fullName: string, classId?: string, rollNo: string | null = null) => {
    const id = `s${++n}`;
    db.rows.student = [
      ...(db.rows.student ?? []),
      {
        id,
        organizationId: ORG,
        branchId: BRANCH,
        fullName,
        admissionNo: `A${n}`,
        status: 'ACTIVE',
        admissionDate: day('2026-06-01'),
      },
    ];
    if (classId) {
      db.rows.enrolment = [
        ...(db.rows.enrolment ?? []),
        {
          id: `e${n}`,
          organizationId: ORG,
          studentId: id,
          academicYearId: YEAR,
          branchId: BRANCH,
          classId,
          rollNo,
          status: 'ACTIVE',
          enrolledOn: day('2026-06-01'),
          endedOn: null,
        },
      ];
    }
    return id;
  };
  return { world, db, audit, identity, enrolments, promotions, student };
}

const query = { branchId: BRANCH, fromYearId: YEAR, toYearId: NEXT_YEAR };

describe('EnrolmentsService', () => {
  it('places a current student without a section, from the start of the year at the earliest', async () => {
    const { db, audit, enrolments, student } = setup();
    const id = student('Ravi');
    const placed = await enrolments.enrol(
      ORG,
      id,
      { academicYearId: NEXT_YEAR, classId: SECTION_A, rollNo: '4' },
      admin,
    );
    expect(placed).toMatchObject({
      classId: SECTION_A,
      rollNo: '4',
      enrolledOn: day('2027-06-01'),
      branchId: BRANCH,
    });
    expect(audit.log.mock.calls[0][2]).toMatchObject({
      action: 'enrol',
      details: { year: '2027-28', section: 'A' },
    });
    await expect(
      enrolments.enrol(ORG, id, { academicYearId: YEAR, classId: SECTION_B }, admin),
    ).rejects.toThrow(ConflictException);
    db.rows.student[0].status = 'TRANSFERRED';
    db.rows.enrolment = [];
    await expect(
      enrolments.enrol(ORG, id, { academicYearId: YEAR, classId: SECTION_B }, admin),
    ).rejects.toThrow('Only a current student');
  });

  it('places from today within a year that has started, refusing a taken roll number', async () => {
    const { enrolments, student } = setup();
    student('Anil', SECTION_A, '1');
    const id = student('Ravi');
    await expect(
      enrolments.enrol(ORG, id, { academicYearId: YEAR, classId: SECTION_A, rollNo: '1' }, admin),
    ).rejects.toThrow('by Anil');
    const placed = await enrolments.enrol(
      ORG,
      id,
      { academicYearId: YEAR, classId: SECTION_A },
      admin,
    );
    expect(placed.enrolledOn.getTime()).toBeGreaterThanOrEqual(day('2026-06-01').getTime());
  });

  it('changes the roll number of the current placement only', async () => {
    const { db, enrolments, student } = setup();
    const id = student('Ravi', SECTION_A, '1');
    student('Anil', SECTION_A, '2');
    expect(await enrolments.update(ORG, id, 'e1', { rollNo: '7' }, admin)).toMatchObject({
      rollNo: '7',
    });
    await expect(enrolments.update(ORG, id, 'e1', { rollNo: '2' }, admin)).rejects.toThrow(
      'by Anil',
    );
    await expect(enrolments.update(ORG, id, 'e9', { rollNo: '3' }, admin)).rejects.toThrow(
      'Enrolment not found',
    );
    db.rows.enrolment[0].status = 'MOVED';
    await expect(enrolments.update(ORG, id, 'e1', { rollNo: '3' }, admin)).rejects.toThrow(
      'Only the current placement',
    );
    await expect(enrolments.update(ORG, id, 'e1', { rollNo: '3' }, northAdmin)).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('PromotionsService: preview', () => {
  it('suggests the same section of the next class, and lists who is still to promote', async () => {
    const { promotions, student, db } = setup();
    student('Ravi', SECTION_A, '1');
    const anil = student('Anil', SECTION_A, '2');
    student('Sita', SECTION_B);
    // Anil is already placed in the next year.
    db.rows.enrolment.push({
      id: 'x',
      organizationId: ORG,
      studentId: anil,
      academicYearId: NEXT_YEAR,
      branchId: BRANCH,
      classId: SECTION_2A,
      status: 'ACTIVE',
      enrolledOn: day('2027-06-01'),
    });
    const view = await promotions.preview(ORG, query, admin);
    expect(view).toMatchObject({
      branch: { name: 'Main' },
      fromYear: { name: '2026-27' },
      toYear: { name: '2027-28' },
    });
    const [a, b] = view.rows;
    expect(a).toMatchObject({
      from: { label: 'Class 1 › A' },
      suggestion: { kind: 'section', sectionId: SECTION_2A },
      nextPlace: { id: CLASS_2, label: 'Class 2' },
      students: [{ fullName: 'Ravi', rollNo: '1' }],
      alreadyPlaced: 1,
    });
    // Class 2 has no section B: the user chooses.
    expect(b).toMatchObject({ from: { label: 'Class 1 › B' }, suggestion: { kind: 'choose' } });
    expect(view.sections.map((s) => s.label)).toEqual([
      'Class 1 › A',
      'Class 1 › B',
      'Class 2 › 2A',
    ]);
  });

  it('suggests completing the final class', async () => {
    const { promotions, student } = setup();
    student('Ravi', SECTION_2A);
    const view = await promotions.preview(ORG, query, admin);
    expect(view.rows[0]).toMatchObject({ suggestion: { kind: 'complete' }, nextPlace: null });
  });

  it("refuses years that are not later, closed, or not the organization's, and other branches", async () => {
    const { world, promotions } = setup();
    await expect(
      promotions.preview(ORG, { ...query, fromYearId: NEXT_YEAR, toYearId: YEAR }, admin),
    ).rejects.toThrow('LATER academic year');
    await expect(promotions.preview(ORG, { ...query, toYearId: 'nope' }, admin)).rejects.toThrow(
      'Both academic years',
    );
    await expect(promotions.preview(ORG, query, northAdmin)).rejects.toThrow(ForbiddenException);
    world.years[1].status = 'CLOSED';
    await expect(promotions.preview(ORG, query, admin)).rejects.toThrow('2027-28 is closed');
  });
});

describe('PromotionsService: apply and undo', () => {
  it('promotes a whole section, keeping free roll numbers, and records the run', async () => {
    const { db, audit, promotions, student } = setup();
    student('Ravi', SECTION_A, '1');
    student('Anil', SECTION_A, '2');
    const result = await promotions.apply(
      ORG,
      {
        ...query,
        keepRollNumbers: true,
        mapping: [
          { fromSectionId: SECTION_A, toSectionId: SECTION_2A },
          { fromSectionId: SECTION_B },
        ],
      },
      admin,
    );
    expect(result).toMatchObject({ promoted: 2, completed: 0 });
    expect(db.rows.enrolment.map((e) => [e.academicYearId, e.status, e.rollNo])).toEqual([
      [YEAR, 'PROMOTED', '1'],
      [YEAR, 'PROMOTED', '2'],
      [NEXT_YEAR, 'ACTIVE', '1'],
      [NEXT_YEAR, 'ACTIVE', '2'],
    ]);
    expect(db.rows.enrolment[0].endedOn).toEqual(day('2027-03-31'));
    expect(db.rows.promotionRun).toHaveLength(1);
    expect(audit.log.mock.calls[0][2]).toMatchObject({
      action: 'promote',
      details: { promoted: 2 },
    });
  });

  it('promotes only the chosen students, without roll numbers unless asked', async () => {
    const { db, promotions, student } = setup();
    const ravi = student('Ravi', SECTION_A, '1');
    student('Anil', SECTION_A, '2');
    const result = await promotions.apply(
      ORG,
      {
        ...query,
        mapping: [{ fromSectionId: SECTION_A, toSectionId: SECTION_2A, studentIds: [ravi] }],
      },
      admin,
    );
    expect(result.promoted).toBe(1);
    expect(db.rows.enrolment.find((e) => e.academicYearId === NEXT_YEAR)).toMatchObject({
      studentId: ravi,
      rollNo: null,
    });
    expect(
      await promotions.apply(
        ORG,
        {
          ...query,
          mapping: [{ fromSectionId: SECTION_A, toSectionId: SECTION_2A, studentIds: [] }],
        },
        admin,
      ),
    ).toEqual({ promoted: 0, completed: 0, runId: null });
  });

  it('completes the final class: the students become outgoing and lose their logins', async () => {
    const { db, identity, promotions, student } = setup();
    const ravi = student('Ravi', SECTION_2A);
    const result = await promotions.apply(
      ORG,
      { ...query, mapping: [{ fromSectionId: SECTION_2A, complete: true }] },
      admin,
    );
    expect(result).toMatchObject({ promoted: 0, completed: 1 });
    expect(db.rows.student[0].status).toBe('COMPLETED');
    expect(db.rows.enrolment[0].status).toBe('COMPLETED');
    expect(db.rows.studentStatusChange[0]).toMatchObject({
      toStatus: 'COMPLETED',
      reason: 'Completed (2026-27)',
    });
    expect(identity.deactivatePortalLogins).toHaveBeenCalledWith(ORG, {
      studentIds: [ravi],
      guardianIds: [],
    });
  });

  it('refuses a target that is not a section of the branch', async () => {
    const { promotions, student } = setup();
    student('Ravi', SECTION_A);
    await expect(
      promotions.apply(
        ORG,
        { ...query, mapping: [{ fromSectionId: SECTION_A, toSectionId: CLASS_2 }] },
        admin,
      ),
    ).rejects.toThrow('Students are placed in a section');
  });

  it('lists the runs of a branch with their years, and undoes one', async () => {
    const { db, promotions, student } = setup();
    student('Ravi', SECTION_A, '1');
    student('Sita', SECTION_2A);
    const { runId } = await promotions.apply(
      ORG,
      {
        ...query,
        mapping: [
          { fromSectionId: SECTION_A, toSectionId: SECTION_2A },
          { fromSectionId: SECTION_2A, complete: true },
        ],
      },
      admin,
    );
    expect(await promotions.listRuns(ORG, BRANCH, admin)).toMatchObject([
      { students: 2, fromYear: '2026-27', toYear: '2027-28' },
    ]);
    expect(await promotions.undo(ORG, runId!, admin)).toEqual({ undone: 2 });
    expect(db.rows.enrolment.map((e) => [e.status, e.endedOn])).toEqual([
      ['ACTIVE', null],
      ['ACTIVE', null],
    ]);
    expect(db.rows.student.map((s) => s.status)).toEqual(['ACTIVE', 'ACTIVE']);
    await expect(promotions.undo(ORG, runId!, admin)).rejects.toThrow('already undone');
  });

  it("refuses an undo once a student changed, or someone else's promotion", async () => {
    const { db, promotions, student } = setup();
    student('Ravi', SECTION_A);
    const { runId } = await promotions.apply(
      ORG,
      { ...query, mapping: [{ fromSectionId: SECTION_A, toSectionId: SECTION_2A }] },
      admin,
    );
    await expect(promotions.undo(ORG, runId!, northAdmin)).rejects.toThrow(ForbiddenException);
    db.rows.student[0].status = 'TRANSFERRED';
    await expect(promotions.undo(ORG, runId!, admin)).rejects.toThrow(
      "Can't undo: 1 student(s) changed since (e.g. Ravi)",
    );
    await expect(promotions.undo(ORG, 'nope', admin)).rejects.toThrow('Promotion not found');
  });
});
