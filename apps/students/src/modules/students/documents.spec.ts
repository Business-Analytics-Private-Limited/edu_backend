/**
 * Unit tests of student documents (ADR-0023), portal logins managed by staff (ADR-0022), the
 * lookups other services use (ADR-0040), and the students service's controllers.
 */
import { Readable } from 'node:stream';
import { ForbiddenException, NotFoundException, StreamableFile } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { FilesClient } from '@app/common/clients/files.client';
import type { IdentityClient } from '@app/common/clients/identity.client';
import { NEXT_YEAR, SECTION_A, SECTION_B, YEAR } from '@app/common/testing/academic-world';
import {
  BRANCH,
  fake,
  fakePrisma,
  ORG,
  OTHER_BRANCH,
  parent,
  routes,
  staff,
} from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import type { EnrolmentsService } from './enrolments.service';
import type { GuardiansService } from './guardians.service';
import type { ImportService } from './import.service';
import { InternalLookupsController } from './internal-lookups.controller';
import { InternalStudentsController } from './internal-students.controller';
import { PortalAccessController } from './portal-access.controller';
import { PortalAccessService } from './portal-access.service';
import type { PromotionsService } from './promotions.service';
import { byRoll, StudentLookupService } from './student-lookup.service';
import { StudentsController } from './students.controller';
import type { StudentsService } from './students.service';

const DOCS = ['view', 'create', 'update', 'delete'].map((a) => `students.document.${a}`);
const admin = staff([
  'students.student.view',
  'students.student.update',
  'students.settings.update',
  ...DOCS,
]);
const northAdmin = staff(['students.student.view', ...DOCS], { branchId: OTHER_BRANCH });
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Two students at BRANCH (Ravi with his mother Latha) and one at OTHER_BRANCH. */
function setup() {
  const db = memoryDb(
    {
      student: [
        {
          id: 'ravi',
          organizationId: ORG,
          branchId: BRANCH,
          fullName: 'Ravi',
          admissionNo: 'A1',
          status: 'ACTIVE',
          dateOfBirth: day('2018-01-01'),
        },
        {
          id: 'sita',
          organizationId: ORG,
          branchId: BRANCH,
          fullName: 'Sita',
          admissionNo: 'A2',
          status: 'TRANSFERRED',
          dateOfBirth: day('2017-01-01'),
        },
        {
          id: 'anil',
          organizationId: ORG,
          branchId: OTHER_BRANCH,
          fullName: 'Anil',
          admissionNo: 'B1',
          status: 'ACTIVE',
          dateOfBirth: day('2016-01-01'),
        },
      ],
      guardian: [
        {
          id: 'latha',
          organizationId: ORG,
          fullName: 'Latha',
          phone: '9876543210',
          email: 'l@x.in',
        },
      ],
      studentGuardian: [
        {
          id: 'sg1',
          organizationId: ORG,
          studentId: 'ravi',
          guardianId: 'latha',
          relation: 'MOTHER',
          isPrimary: true,
        },
      ],
      documentType: [
        {
          id: 'tc',
          organizationId: ORG,
          name: 'Transfer certificate',
          isRequired: true,
          visibleInPortal: true,
        },
        { id: 'aadhaar', organizationId: ORG, name: 'Aadhaar copy', isRequired: true },
        { id: 'old', organizationId: ORG, name: 'Old form', isActive: false },
      ],
      enrolment: [
        {
          id: 'e1',
          organizationId: ORG,
          studentId: 'ravi',
          academicYearId: YEAR,
          branchId: BRANCH,
          classId: SECTION_A,
          rollNo: '10',
          status: 'ACTIVE',
          enrolledOn: day('2026-06-01'),
          endedOn: null,
        },
        {
          id: 'e2',
          organizationId: ORG,
          studentId: 'sita',
          academicYearId: YEAR,
          branchId: BRANCH,
          classId: SECTION_A,
          rollNo: '2',
          status: 'LEFT',
          enrolledOn: day('2026-06-01'),
          endedOn: day('2026-08-31'),
        },
        {
          id: 'e3',
          organizationId: ORG,
          studentId: 'anil',
          academicYearId: YEAR,
          branchId: OTHER_BRANCH,
          classId: SECTION_B,
          rollNo: null,
          status: 'ACTIVE',
          enrolledOn: day('2026-07-01'),
          endedOn: null,
        },
      ],
    },
    schemaOf('students'),
  );
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  const files = fake<FilesClient>();
  files.save.mockResolvedValue({
    id: 'f1',
    originalName: 'tc.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 1200,
  } as never);
  files.open.mockResolvedValue({
    file: { originalName: 'tc.pdf', mimeType: 'application/pdf', sizeBytes: 3 },
    stream: Readable.from(['abc']),
  } as never);
  const identity = fake<IdentityClient>();
  identity.portalLogins.mockResolvedValue([] as never);
  return {
    db,
    prisma,
    audit,
    files,
    identity,
    documents: new DocumentsService(prisma as never, audit, files),
    access: new PortalAccessService(prisma as never, audit, identity),
    lookups: new StudentLookupService(prisma as never),
  };
}

describe('DocumentsService: types', () => {
  it('lists types for those who see documents or manage settings', async () => {
    const { documents } = setup();
    expect((await documents.listTypes(ORG, admin)).map((t) => t.name)).toEqual([
      'Aadhaar copy',
      'Old form',
      'Transfer certificate',
    ]);
    expect(await documents.listTypes(ORG, staff([]))).toEqual([]);
  });

  it('adds, renames and deletes an unused type, for the whole organization only', async () => {
    const { db, audit, documents } = setup();
    const type = await documents.createType(ORG, { name: ' Photo ' } as never, admin);
    await documents.updateType(
      ORG,
      type.id,
      { name: ' Passport photo ', isRequired: true } as never,
      admin,
    );
    expect(db.rows.documentType.at(-1)).toMatchObject({ name: 'Passport photo', isRequired: true });
    expect(await documents.deleteType(ORG, type.id, admin)).toEqual({ deleted: true });
    expect(audit.log.mock.calls.map((c) => c[2].action)).toEqual(['create', 'update', 'delete']);
    expect(() =>
      documents.createType(
        ORG,
        { name: 'x' } as never,
        staff(['students.settings.update'], { branchId: BRANCH }),
      ),
    ).toThrow(ForbiddenException);
    await expect(documents.updateType(ORG, 'nope', {} as never, admin)).rejects.toThrow(
      'Document type not found',
    );
  });

  it('refuses to delete a type students have documents of', async () => {
    const { documents } = setup();
    await documents.upload(ORG, 'ravi', 'tc', {} as never, admin);
    await expect(documents.deleteType(ORG, 'tc', admin)).rejects.toThrow(
      'Students have documents of this type',
    );
  });
});

describe("DocumentsService: a student's documents", () => {
  it('uploads a document and lists it, with the required types still missing', async () => {
    const { audit, documents } = setup();
    const doc = await documents.upload(ORG, 'ravi', 'tc', {} as never, admin);
    expect(doc).toMatchObject({
      status: 'UPLOADED',
      uploadedByName: 'Asha Rao',
      file: { id: 'f1', originalName: 'tc.pdf', sizeBytes: 1200 },
    });
    expect(audit.log.mock.calls[0][2]).toMatchObject({
      action: 'upload document',
      branchId: BRANCH,
    });
    const list = await documents.list(ORG, 'ravi', admin);
    expect(list.documents).toHaveLength(1);
    expect(list.missing).toEqual([{ id: 'aadhaar', name: 'Aadhaar copy' }]);
  });

  it('refuses an unknown or unused type, and removes the stored file if saving fails', async () => {
    const { files, db, documents } = setup();
    await expect(documents.upload(ORG, 'ravi', 'nope', {} as never, admin)).rejects.toThrow(
      "Choose one of the organization's document types",
    );
    await expect(documents.upload(ORG, 'ravi', 'old', {} as never, admin)).rejects.toThrow(
      'Old form is not in use any more',
    );
    db.studentDocument.create.mockRejectedValueOnce(new Error('database down'));
    await expect(documents.upload(ORG, 'ravi', 'tc', {} as never, admin)).rejects.toThrow(
      'database down',
    );
    expect(files.remove).toHaveBeenCalledWith(['f1'], admin);
  });

  it("hides another branch's student's documents", async () => {
    const { documents } = setup();
    await expect(documents.list(ORG, 'ravi', northAdmin)).rejects.toThrow('Student not found');
    await expect(documents.list(ORG, 'ravi', staff(['students.student.view']))).rejects.toThrow(
      'Student not found',
    );
    await expect(
      documents.upload(
        ORG,
        'anil',
        'tc',
        {} as never,
        staff(['students.student.view', ...DOCS], { branchId: BRANCH }),
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('verifies a document, and rejects one only with a reason (it then counts as missing)', async () => {
    const { documents } = setup();
    const doc = await documents.upload(ORG, 'ravi', 'tc', {} as never, admin);
    expect(
      await documents.review(ORG, 'ravi', doc.id, { status: 'VERIFIED' } as never, admin),
    ).toMatchObject({ status: 'VERIFIED', verifiedByName: 'Asha Rao' });
    await expect(
      documents.review(ORG, 'ravi', doc.id, { status: 'REJECTED', note: ' ' } as never, admin),
    ).rejects.toThrow('Say why');
    await documents.review(
      ORG,
      'ravi',
      doc.id,
      { status: 'REJECTED', note: 'Blurred' } as never,
      admin,
    );
    expect((await documents.list(ORG, 'ravi', admin)).missing.map((t) => t.id)).toEqual([
      'tc',
      'aadhaar',
    ]);
    await expect(
      documents.review(ORG, 'ravi', 'nope', { status: 'VERIFIED' } as never, admin),
    ).rejects.toThrow('Document not found');
  });

  it('downloads (recorded in the audit log) and deletes a document with its file', async () => {
    const { db, audit, files, documents } = setup();
    const doc = await documents.upload(ORG, 'ravi', 'tc', {} as never, admin);
    await documents.download(ORG, 'ravi', doc.id, admin);
    expect(audit.log.mock.calls.at(-1)![2]).toMatchObject({
      action: 'download document',
      details: { documentId: doc.id },
    });
    expect(files.open).toHaveBeenCalledWith('f1', admin);
    await expect(
      documents.download(ORG, 'ravi', doc.id, staff(['students.student.view'])),
    ).rejects.toThrow('Document not found');
    expect(await documents.delete(ORG, 'ravi', doc.id, admin)).toEqual({ deleted: true });
    expect(db.rows.studentDocument).toEqual([]);
    expect(files.remove).toHaveBeenCalledWith(['f1'], admin);
  });

  it("shows parents only their children's documents of portal types", async () => {
    const { documents } = setup();
    const tc = await documents.upload(ORG, 'ravi', 'tc', {} as never, admin);
    const id = await documents.upload(ORG, 'ravi', 'aadhaar', {} as never, admin);
    const mother = parent(['ravi']);
    expect((await documents.portalList(mother, 'ravi')).map((d) => d.id)).toEqual([tc.id]);
    await documents.portalDownload(mother, 'ravi', tc.id);
    await expect(documents.portalDownload(mother, 'ravi', id.id)).rejects.toThrow(
      'Document not found',
    );
    expect(() => documents.portalList(mother, 'anil')).toThrow('Student not found');
  });
});

describe('PortalAccessService', () => {
  const login = {
    id: 'u1',
    name: 'Ravi',
    email: 'ravi@x.in',
    kind: 'STUDENT',
    status: 'ACTIVE',
    studentId: 'ravi',
  };

  it('gives a current student their login, and a guardian theirs', async () => {
    const { identity, audit, access } = setup();
    identity.createPortalLogin.mockResolvedValue(login as never);
    expect(
      await access.grant(
        ORG,
        'ravi',
        { for: 'STUDENT', email: 'ravi@x.in', password: 'secret123' } as never,
        admin,
      ),
    ).toEqual({
      id: 'u1',
      name: 'Ravi',
      email: 'ravi@x.in',
      kind: 'STUDENT',
      status: 'ACTIVE',
    });
    await access.grant(
      ORG,
      'ravi',
      { for: 'GUARDIAN', guardianId: 'latha', email: 'l@x.in', password: 'secret123' } as never,
      admin,
    );
    expect(identity.createPortalLogin.mock.calls[1][1]).toMatchObject({
      kind: 'PARENT',
      guardianId: 'latha',
      name: 'Latha',
    });
    expect(audit.log.mock.calls[0][2].action).toBe('grant portal access');
  });

  it('refuses an outgoing student, a guardian not linked, the portal switched off', async () => {
    const { access } = setup();
    await expect(access.grant(ORG, 'sita', { for: 'STUDENT' } as never, admin)).rejects.toThrow(
      'Outgoing students have no portal access',
    );
    await expect(access.grant(ORG, 'ravi', { for: 'GUARDIAN' } as never, admin)).rejects.toThrow(
      'Choose the guardian',
    );
    await expect(
      access.grant(ORG, 'ravi', { for: 'GUARDIAN', guardianId: 'nope' } as never, admin),
    ).rejects.toThrow('not linked to this student');
    expect(() =>
      access.grant(ORG, 'ravi', { for: 'STUDENT' } as never, { ...admin, enabledModules: [] }),
    ).toThrow('portal is not switched on');
  });

  it('removes a login of the student or their guardians only', async () => {
    const { identity, access } = setup();
    identity.portalLogins.mockResolvedValue([login] as never);
    expect(await access.revoke(ORG, 'ravi', 'u1', admin)).toEqual({ removed: true });
    expect(identity.deletePortalLogin).toHaveBeenCalledWith(ORG, 'u1', admin);
    expect(identity.portalLogins).toHaveBeenCalledWith(ORG, {
      studentIds: ['ravi'],
      guardianIds: ['latha'],
    });
    await expect(access.revoke(ORG, 'ravi', 'u9', admin)).rejects.toThrow(
      'Login not found for this student',
    );
  });
});

describe('StudentLookupService', () => {
  it('gives the students placed in a section on a day, in roll order', async () => {
    const { lookups } = setup();
    expect(await lookups.placedIn(ORG, SECTION_A, YEAR, day('2026-07-01'))).toEqual([
      { studentId: 'sita', fullName: 'Sita', admissionNo: 'A2', rollNo: '2' },
      { studentId: 'ravi', fullName: 'Ravi', admissionNo: 'A1', rollNo: '10' },
    ]);
    expect(
      (await lookups.placedIn(ORG, SECTION_A, YEAR, day('2026-09-15'))).map((s) => s.studentId),
    ).toEqual(['ravi']);
    expect(
      [
        { rollNo: null, fullName: 'B' },
        { rollNo: null, fullName: 'A' },
      ].sort(byRoll as never),
    ).toEqual([
      { rollNo: null, fullName: 'A' },
      { rollNo: null, fullName: 'B' },
    ]);
  });

  it('counts students per section and per branch on a day', async () => {
    const { lookups } = setup();
    expect(await lookups.countsBySection(ORG, BRANCH, YEAR, day('2026-07-01'))).toEqual({
      [SECTION_A]: 2,
    });
    expect(
      await lookups.countsAtBranches(ORG, [BRANCH, OTHER_BRANCH], YEAR, day('2026-07-01')),
    ).toEqual([
      { branchId: BRANCH, classId: SECTION_A, count: 2 },
      { branchId: OTHER_BRANCH, classId: SECTION_B, count: 1 },
    ]);
  });

  it('finds placements, students, admission numbers and roll numbers', async () => {
    const { lookups } = setup();
    expect(await lookups.placementOn(ORG, 'anil', day('2026-06-15'))).toEqual({ placement: null });
    expect((await lookups.placementOn(ORG, 'anil', day('2026-07-15'))).placement).toMatchObject({
      classId: SECTION_B,
    });
    expect((await lookups.find(ORG, 'sita')).student).toMatchObject({ status: 'TRANSFERRED' });
    expect(await lookups.many(ORG, ['ravi', 'anil'])).toHaveLength(2);
    expect(await lookups.byAdmissionNos(ORG, ['a1'], true)).toHaveLength(1);
    expect(await lookups.byAdmissionNos(ORG, ['a1'])).toHaveLength(0);
    expect(await lookups.rollNos(ORG, SECTION_A, ['ravi', 'sita'])).toEqual({
      ravi: '10',
      sita: '2',
    });
  });

  it('lists current students with their section, contacts and placements in a range', async () => {
    const { lookups } = setup();
    expect(await lookups.activeAt(ORG, [BRANCH], day('2026-07-01'))).toEqual([
      {
        id: 'ravi',
        fullName: 'Ravi',
        admissionNo: 'A1',
        branchId: BRANCH,
        classId: SECTION_A,
        rollNo: '10',
      },
    ]);
    expect((await lookups.activeAt(ORG, null, day('2026-06-10'))).map((s) => s.classId)).toEqual([
      SECTION_A,
      null,
    ]);
    expect(await lookups.contactsOf(ORG, ['ravi', 'anil'])).toEqual({
      ravi: { phone: '9876543210', email: 'l@x.in' },
    });
    const during = await lookups.placementsDuring(
      ORG,
      YEAR,
      [SECTION_A],
      day('2026-09-01'),
      day('2026-09-30'),
    );
    expect(during.map((p) => p.studentId)).toEqual(['ravi']);
    expect(
      await lookups.placementsDuring(
        ORG,
        NEXT_YEAR,
        [SECTION_A],
        day('2027-09-01'),
        day('2027-09-30'),
      ),
    ).toEqual([]);
  });

  it('gives the portal its students, with guardians when asked', async () => {
    const { lookups } = setup();
    const [ravi] = await lookups.portalStudents(ORG, ['ravi'], true);
    expect(ravi).toMatchObject({
      fullName: 'Ravi',
      enrolments: [{ rollNo: '10' }],
      guardians: [{ relation: 'MOTHER', guardian: { fullName: 'Latha' } }],
    });
    expect(await lookups.portalStudents(ORG, ['ravi'])).toHaveLength(1);
  });
});

describe('InternalStudentsController', () => {
  it("answers a guardian's children, dashboard numbers, usage and current students per branch", async () => {
    const { prisma } = setup();
    const internal = new InternalStudentsController(prisma as never);
    expect(await internal.guardianStudentIds(ORG, 'latha')).toEqual(['ravi']);
    expect(await internal.dashboard(ORG, { wholeOrganization: true } as never)).toEqual({
      current: 2,
      outgoing: 1,
    });
    expect(await internal.dashboard(ORG, { branchIds: [OTHER_BRANCH] } as never)).toEqual({
      current: 1,
      outgoing: 0,
    });
    expect(await internal.dashboard(ORG, {} as never)).toEqual({ current: 0, outgoing: 0 });
    expect(await internal.usage(ORG, { branchId: BRANCH } as never)).toEqual({
      students: 2,
      currentStudents: 1,
      enrolments: 0,
    });
    expect(
      await internal.usage(ORG, { academicYearId: YEAR, classId: SECTION_A } as never),
    ).toMatchObject({ enrolments: 2 });
    expect(await internal.currentPerBranch(ORG)).toEqual({ [BRANCH]: 1, [OTHER_BRANCH]: 1 });
  });
});

describe('Students controllers', () => {
  const user = staff([]);
  const body = { x: 1 } as never;

  it('hand every route to the services', async () => {
    const students = fake<StudentsService>();
    const guardians = fake<GuardiansService>();
    const enrolments = fake<EnrolmentsService>();
    const promotions = fake<PromotionsService>();
    const importer = fake<ImportService>();
    const c = new StudentsController(students, guardians, enrolments, promotions, importer);
    await routes(c, students as never, [
      ['list', [ORG, body, user], 'list', [ORG, body, user]],
      ['admit', [ORG, body, user], 'admit', [ORG, body, user]],
      ['get', [ORG, 's', user], 'get', [ORG, 's', user]],
      ['update', [ORG, 's', body, user], 'update', [ORG, 's', body, user]],
      ['leave', [ORG, 's', body, user], 'leave', [ORG, 's', body, user]],
      ['readmit', [ORG, 's', body, user], 'readmit', [ORG, 's', body, user]],
      ['changeSection', [ORG, 's', body, user], 'changeSection', [ORG, 's', body, user]],
      ['changeBranch', [ORG, 's', body, user], 'changeBranch', [ORG, 's', body, user]],
      ['delete', [ORG, 's', user], 'delete', [ORG, 's', user]],
    ]);
    await routes(c, guardians as never, [
      ['searchGuardians', [ORG, { phone: '98' }, user], 'search', [ORG, '98', user]],
      ['addGuardian', [ORG, 's', body, user], 'add', [ORG, 's', body, user]],
      ['updateGuardian', [ORG, 's', 'g', body, user], 'update', [ORG, 's', 'g', body, user]],
      ['removeGuardian', [ORG, 's', 'g', user], 'remove', [ORG, 's', 'g', user]],
    ]);
    await routes(c, enrolments as never, [
      ['enrol', [ORG, 's', body, user], 'enrol', [ORG, 's', body, user]],
      ['updateEnrolment', [ORG, 's', 'e', body, user], 'update', [ORG, 's', 'e', body, user]],
    ]);
    await routes(c, promotions as never, [
      ['previewPromotion', [ORG, body, user], 'preview', [ORG, body, user]],
      ['applyPromotion', [ORG, body, user], 'apply', [ORG, body, user]],
      ['listPromotions', [ORG, { branchId: BRANCH }, user], 'listRuns', [ORG, BRANCH, user]],
      ['undoPromotion', [ORG, 'r', user], 'undo', [ORG, 'r', user]],
    ]);
    await routes(c, importer as never, [
      ['importStudents', [ORG, body, user], 'importStudents', [ORG, body, user]],
      ['listImports', [ORG, body, user], 'listRuns', [ORG, body, user]],
      ['getImport', [ORG, 'r', user], 'getRun', [ORG, 'r', user]],
      ['setNumbering', [ORG, body, user], 'setNumbering', [ORG, body, user]],
    ]);

    const access = fake<PortalAccessService>();
    await routes(new PortalAccessController(access), access as never, [
      ['grant', [ORG, 's', body, user], 'grant', [ORG, 's', body, user]],
      ['revoke', [ORG, 's', 'u', user], 'revoke', [ORG, 's', 'u', user]],
    ]);

    const lookups = fake<StudentLookupService>();
    const date = '2026-07-01T09:00:00Z';
    await routes(new InternalLookupsController(lookups), lookups as never, [
      [
        'placedIn',
        [ORG, { classId: 'c', academicYearId: 'y', date }],
        'placedIn',
        [ORG, 'c', 'y', day('2026-07-01')],
      ],
      [
        'countsBySection',
        [ORG, { branchId: 'b', academicYearId: 'y', date }],
        'countsBySection',
        [ORG, 'b', 'y', day('2026-07-01')],
      ],
      [
        'countsAtBranches',
        [ORG, { branchIds: ['b'], academicYearId: 'y', date }],
        'countsAtBranches',
        [ORG, ['b'], 'y', day('2026-07-01')],
      ],
      [
        'placementOn',
        [ORG, { studentId: 's', date }],
        'placementOn',
        [ORG, 's', day('2026-07-01')],
      ],
      ['find', [ORG, { studentId: 's' }], 'find', [ORG, 's']],
      ['many', [ORG, { studentIds: ['s'] }], 'many', [ORG, ['s']]],
      [
        'byAdmissionNos',
        [ORG, { admissionNos: ['A1'], ignoreCase: true }],
        'byAdmissionNos',
        [ORG, ['A1'], true],
      ],
      ['rollNos', [ORG, { classId: 'c', studentIds: ['s'] }], 'rollNos', [ORG, 'c', ['s']]],
      ['activeAt', [ORG, { date }], 'activeAt', [ORG, null, day('2026-07-01')]],
      ['contacts', [ORG, { studentIds: ['s'] }], 'contactsOf', [ORG, ['s']]],
      [
        'placementsDuring',
        [ORG, { academicYearId: 'y', classIds: ['c'], from: '2026-07-01', to: '2026-07-31' }],
        'placementsDuring',
        [ORG, 'y', ['c'], day('2026-07-01'), day('2026-07-31')],
      ],
      [
        'portalStudents',
        [ORG, { studentIds: ['s'], withGuardians: true }],
        'portalStudents',
        [ORG, ['s'], true],
      ],
    ]);
  });

  it('hands document routes to the service, and sends files back as downloads', async () => {
    const documents = fake<DocumentsService>();
    const c = new DocumentsController(documents);
    await routes(c, documents as never, [
      ['listTypes', [ORG, user], 'listTypes', [ORG, user]],
      ['createType', [ORG, body, user], 'createType', [ORG, body, user]],
      ['updateType', [ORG, 't', body, user], 'updateType', [ORG, 't', body, user]],
      ['deleteType', [ORG, 't', user], 'deleteType', [ORG, 't', user]],
      ['list', [ORG, 's', user], 'list', [ORG, 's', user]],
      [
        'upload',
        [ORG, 's', { documentTypeId: 't' }, 'file', user],
        'upload',
        [ORG, 's', 't', 'file', user],
      ],
      ['review', [ORG, 's', 'd', body, user], 'review', [ORG, 's', 'd', body, user]],
      ['delete', [ORG, 's', 'd', user], 'delete', [ORG, 's', 'd', user]],
      ['portalList', ['s', user], 'portalList', [user, 's']],
    ]);
    const opened = {
      file: { originalName: 'my tc.pdf', mimeType: 'application/pdf', sizeBytes: 3 },
      stream: Readable.from(['abc']),
    };
    documents.download.mockResolvedValue(opened as never);
    documents.portalDownload.mockResolvedValue(opened as never);
    const res = { set: jest.fn() };
    expect(await c.download(ORG, 's', 'd', user, res as never)).toBeInstanceOf(StreamableFile);
    expect(res.set.mock.calls[0][0]).toMatchObject({
      'Content-Type': 'application/pdf',
      'Content-Disposition': "attachment; filename*=UTF-8''my%20tc.pdf",
    });
    expect(await c.portalDownload('s', 'd', user, res as never)).toBeInstanceOf(StreamableFile);
  });
});
