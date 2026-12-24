/**
 * Unit tests of the Portal service: a parent or student sees only linked students, attendance
 * and results only when those modules are on, and names instead of ids.
 */
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AcademicClient } from '@app/common/clients/academic.client';
import type { AttendanceClient } from '@app/common/clients/attendance.client';
import type { EvaluationClient } from '@app/common/clients/evaluation.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import type { TenantClient } from '@app/common/clients/tenant.client';
import { BRANCH, fake, ORG, parent, routes } from '@app/common/testing/fakes';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';

const S1 = 's1';
const student = {
  id: S1,
  fullName: 'Ravi',
  branchId: BRANCH,
  enrolments: [{ classId: 'c1', rollNo: '7', academicYearId: 'y1' }],
};

function setup() {
  const evaluation = fake<EvaluationClient>();
  const attendance = fake<AttendanceClient>();
  const tenant = fake<TenantClient>();
  const academic = fake<AcademicClient>();
  const students = fake<StudentsClient>();
  academic.classTree.mockResolvedValue({ label: (id: string) => `Junior › ${id}` } as never);
  tenant.organization.mockResolvedValue({ name: 'Sri Vidya', timeZone: 'Asia/Kolkata' } as never);
  academic.branches.mockResolvedValue([{ id: BRANCH, name: 'Main' }] as never);
  academic.academicYears.mockResolvedValue([{ id: 'y1', name: '2026-27' }] as never);
  const service = new PortalService(evaluation, attendance, tenant, academic, students);
  return { evaluation, attendance, academic, students, service };
}

describe('PortalService', () => {
  it("shows who is logged in and their students' places by name", async () => {
    const { students, service } = setup();
    students.portalStudents.mockResolvedValue([
      student,
      { ...student, id: 's2', enrolments: [], branchId: 'gone' },
    ] as never);
    const me = await service.me(parent([S1, 's2']));
    expect(me).toMatchObject({
      name: 'Ravi Kumar',
      kind: 'parent',
      attendance: true,
      results: true,
    });
    expect(me.students[0]).toMatchObject({
      organization: { name: 'Sri Vidya', timeZone: 'Asia/Kolkata' },
      branch: { name: 'Main' },
      placement: { academicYear: '2026-27', section: 'Junior › c1', rollNo: '7' },
    });
    expect(me.students[1]).toMatchObject({ branch: { name: '' }, placement: null });
  });

  it('shows a linked student, and 404 for any other', async () => {
    const { students, service } = setup();
    students.portalStudents.mockResolvedValue([
      { ...student, enrolments: [{ ...student.enrolments[0], academicYearId: 'old' }] },
    ] as never);
    await expect(service.student(parent([S1]), S1)).resolves.toMatchObject({
      placement: { academicYear: '' },
    });
    expect(students.portalStudents).toHaveBeenCalledWith(ORG, [S1], true);
    await expect(service.student(parent([S1]), 'other')).rejects.toThrow(NotFoundException);
    students.portalStudents.mockResolvedValue([]);
    await expect(service.student(parent([S1]), S1)).rejects.toThrow(NotFoundException);
  });

  it('reads attendance and asks for leave through the Attendance service', async () => {
    const { attendance, service } = setup();
    const user = parent([S1]);
    attendance.forStudent.mockResolvedValue({ counts: {} } as never);
    await service.attendance(user, S1, { from: '2026-06-01', to: '2026-06-30' });
    expect(attendance.forStudent).toHaveBeenCalledWith(ORG, S1, '2026-06-01', '2026-06-30');
    const leave = { fromDate: '2026-12-10', toDate: '2026-12-10', reason: 'Fever' };
    await service.requestLeave(user, S1, leave);
    expect(attendance.requestLeave).toHaveBeenCalledWith(user, S1, leave);
  });

  it('refuses attendance when the module is off', () => {
    const { service } = setup();
    const user = parent([S1], { enabledModules: ['portal'] });
    expect(() => service.attendance(user, S1, { from: 'a', to: 'b' })).toThrow(ForbiddenException);
    expect(() => service.requestLeave(user, S1, {} as never)).toThrow(ForbiddenException);
    expect(() => service.attendance(parent([]), S1, { from: 'a', to: 'b' })).toThrow(
      NotFoundException,
    );
  });

  it('reads results and report cards through the Evaluation service, when it is on', async () => {
    const { evaluation, service } = setup();
    const user = parent([S1]);
    await service.exams(user, S1);
    await service.examResult(user, S1, 'e1');
    await service.reportCard(user, S1, 'e1');
    expect(evaluation.portalExams).toHaveBeenCalledWith(ORG, S1);
    expect(evaluation.portalResult).toHaveBeenCalledWith(ORG, S1, 'e1');
    expect(evaluation.portalReportCard).toHaveBeenCalledWith(ORG, S1, 'e1', false);
    service.reportCard(parent([S1]), S1, 'e1', true);
    expect(evaluation.portalReportCard).toHaveBeenLastCalledWith(ORG, S1, 'e1', true);
    expect(() => service.exams(parent([S1], { enabledModules: ['portal'] }), S1)).toThrow(
      'Results are not switched on for your school',
    );
  });
});

describe('PortalController', () => {
  it('hands every route to the service', async () => {
    const service = fake<PortalService>();
    const user = parent([S1]);
    const range = { from: '2026-06-01', to: '2026-06-30' };
    const leave = { fromDate: '2026-12-10', toDate: '2026-12-10', reason: 'Fever' };
    await routes(new PortalController(service), service as never, [
      ['me', [user], 'me', [user]],
      ['student', [S1, user], 'student', [user, S1]],
      ['attendance', [S1, range, user], 'attendance', [user, S1, range]],
      ['requestLeave', [S1, leave, user], 'requestLeave', [user, S1, leave]],
      ['exams', [S1, user], 'exams', [user, S1]],
      ['examResult', [S1, 'e1', user], 'examResult', [user, S1, 'e1']],
    ]);
  });

  it('sends a report card as a PDF download', async () => {
    const service = fake<PortalService>();
    service.reportCard.mockResolvedValue({
      pdf: Buffer.from('%PDF'),
      fileName: 'Ravi – Term 1.pdf',
    });
    const res = { set: jest.fn() };
    await new PortalController(service).reportCard(S1, 'e1', parent([S1]), res as never);
    expect(res.set.mock.calls[0][0]).toMatchObject({
      'Content-Type': 'application/pdf',
      'Content-Length': '4',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent('Ravi – Term 1.pdf')}`,
    });
  });
});
