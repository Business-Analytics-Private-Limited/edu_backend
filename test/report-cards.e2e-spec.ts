/**
 * Report cards, part 2 (ADR-0043) over HTTP, for a school: an internal exam added to the annual
 * exam, the consolidated report card with weights, remarks, the branch's signature, the live
 * preview and the portal. Also: which reports each type of organization has, and that another
 * branch's admin and another organization see and change none of it.
 *
 * Organization "rcs" (School): branches KKP (section A: Anil, Bhavya) and TPT.
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  branchId,
  classId,
  createOrganization,
  createTestApp,
  createYear,
  loginSuperAdmin,
  loginUser,
} from './helpers';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

describe('Report cards, part 2', () => {
  let app: INestApplication;
  let admin: string;
  let tptAdmin: string;
  let other: string;
  let degree: string;
  const ids: Record<string, string> = {};
  const api = () => request(app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const get = (token: string, path: string, status = 200) =>
    api().get(`/api/v1${path}`).set(as(token)).expect(status);
  const post = (token: string, path: string, body: object, status = 201) =>
    api().post(`/api/v1${path}`).set(as(token)).send(body).expect(status);
  /** Expects a PDF answer. */
  const pdf = async (req: request.Test) => {
    const res = await req.buffer(true).parse((r, done) => {
      const parts: Buffer[] = [];
      r.on('data', (c: Buffer) => parts.push(c));
      r.on('end', () => done(null, Buffer.concat(parts)));
    });
    expect(res.status).toBeLessThan(300);
    expect((res.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  };
  const exam = (
    name: string,
    startsOn: string,
    maxMarks: number,
    extra: object = {},
    status = 201,
  ) =>
    post(
      admin,
      '/exams',
      {
        examTypeId: ids.TYPE,
        academicYearId: ids.YEAR,
        classId: ids.C8,
        name,
        startsOn,
        endsOn: startsOn,
        subjects: [{ subjectId: ids.MAT, maxMarks, passMarks: maxMarks * 0.35 }],
        ...extra,
      },
      status,
    );
  const mark = (examId: string, anil: number, bhavya: number) =>
    api()
      .put(`/api/v1/exams/${examId}/marks`)
      .set(as(admin))
      .send({
        sectionId: ids.A,
        entries: [
          { studentId: ids.Anil, subjectId: ids.MAT, status: 'PRESENT', marks: anil },
          { studentId: ids.Bhavya, subjectId: ids.MAT, status: 'PRESENT', marks: bhavya },
        ],
      })
      .expect(200);

  beforeAll(async () => {
    app = await createTestApp();
    const superAdmin = await loginSuperAdmin(app);
    const modules = ['academic', 'students', 'attendance', 'evaluation', 'portal'];
    const orgId = await createOrganization(app, superAdmin, 'rcs', 'admin@rc.test', {
      type: 'SCHOOL',
      branches: [
        { name: 'KKP', code: 'KKP' },
        { name: 'TPT', code: 'TPT' },
      ],
      modules,
    });
    await createOrganization(app, superAdmin, 'rcs-other', 'admin@rc-other.test', {
      type: 'SCHOOL',
      modules,
    });
    await createOrganization(app, superAdmin, 'rcs-degree', 'admin@rc-degree.test', {
      type: 'DEGREE',
      modules,
    });
    admin = await loginUser(app, 'admin@rc.test', 'Admin@12345');
    other = await loginUser(app, 'admin@rc-other.test', 'Admin@12345');
    degree = await loginUser(app, 'admin@rc-degree.test', 'Admin@12345');
    ids.YEAR = await createYear(app, admin, '2026-27', '2026-06-01', '2027-03-31', true);
    ids.KKP = await branchId(app, superAdmin, orgId, 'KKP');
    ids.TPT = await branchId(app, superAdmin, orgId, 'TPT');
    await api()
      .put('/api/v1/academic-structure/school-classes')
      .set(as(admin))
      .send({ codes: ['C8'] })
      .expect(200);
    ids.C8 = await classId(app, admin, ['C8']);
    ids.A = (
      await post(admin, `/branches/${ids.KKP}/sections`, {
        parentId: ids.C8,
        name: 'Section A',
        code: 'A',
      })
    ).body.id;
    ids.MAT = (await post(admin, '/subjects', { code: 'MAT', name: 'Maths' })).body.id;
    const roles = await get(admin, '/roles');
    await post(admin, '/users', {
      name: 'TPT Admin',
      email: 'tpt@rc.test',
      password: 'Staff@12345',
      roles: [
        {
          roleId: roles.body.find((r: { name: string }) => r.name === 'Branch admin').id,
          branchId: ids.TPT,
        },
      ],
    });
    tptAdmin = await loginUser(app, 'tpt@rc.test', 'Staff@12345');
    for (const [i, name] of ['Anil', 'Bhavya'].entries()) {
      const s = await post(admin, '/students', {
        branchId: ids.KKP,
        admissionNo: `RC${i + 1}`,
        admissionDate: '2026-06-10',
        fullName: name,
        dateOfBirth: '2012-01-01',
        gender: 'MALE',
        enrolment: { academicYearId: ids.YEAR, classId: ids.A, rollNo: `${i + 1}` },
        guardians: [{ fullName: `${name} parent`, relation: 'FATHER', phone: '9876543210' }],
      });
      ids[name] = s.body.id;
    }
    const type = await post(admin, '/exam-types', { name: 'School exam', code: 'SE' });
    ids.TYPE = type.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('adds the internal marks to the exam and gives the chosen exams back', async () => {
    ids.FA1 = (await exam('FA1', '2026-07-10', 25)).body.id;
    ids.INT = (await exam('Internal', '2026-09-01', 20)).body.id;
    ids.ANNUAL = (
      await exam('Annual', '2026-09-10', 80, {
        internalExamIds: [ids.INT],
        consolidatedExams: [{ examId: ids.FA1, weight: 20 }],
      })
    ).body.id;
    // An exam that is itself made of others can't be a part.
    await exam('Bad', '2026-09-20', 80, { internalExamIds: [ids.ANNUAL] }, 400);
    await mark(ids.FA1, 20, 25);
    await mark(ids.INT, 15, 20);
    await mark(ids.ANNUAL, 45, 20);
    const expected = {
      internalExams: [expect.objectContaining({ id: ids.INT, name: 'Internal' })],
      consolidatedExams: [expect.objectContaining({ id: ids.FA1, name: 'FA1', weight: 20 })],
      ownWeight: 80,
    };
    expect((await get(admin, `/exams/${ids.ANNUAL}`)).body).toMatchObject(expected);
    const list = (await get(admin, '/exams')).body as { id: string }[];
    expect(list.find((e) => e.id === ids.ANNUAL)).toMatchObject(expected);

    const results = await get(admin, `/exams/${ids.ANNUAL}/results`);
    const rows = Object.fromEntries(
      results.body.students.map((s: { studentId: string }) => [s.studentId, s]),
    );
    expect(rows[ids.Anil]).toMatchObject({ total: 60, maxTotal: 100, result: 'PASS' });
    // 20 of 80 is below the exam's own pass marks, although 40 of 100 is above 35 %.
    expect(rows[ids.Bhavya]).toMatchObject({ total: 40, result: 'FAIL' });
  });

  it('keeps the brand color, the watermark and a signature per branch', async () => {
    const settings = '/api/v1/report-card-settings';
    await api().put(settings).set(as(admin)).send({ primaryColor: 'blue' }).expect(400);
    const saved = await api()
      .put(settings)
      .set(as(admin))
      .send({ primaryColor: '#1d4ed8', watermark: false })
      .expect(200);
    expect(saved.body).toMatchObject({ primaryColor: '#1d4ed8', watermark: false });
    expect((await get(other, '/report-card-settings')).body.primaryColor).toBeNull();

    const image = `${settings}/branches/${ids.KKP}/signature`;
    await api().put(image).set(as(admin)).attach('file', PNG, 'sign.png').expect(200);
    await api().put(image).set(as(tptAdmin)).attach('file', PNG, 'sign.png').expect(403);
    await api().put(image).set(as(other)).attach('file', PNG, 'sign.png').expect(404);
    await api()
      .get(image)
      .set(as(admin))
      .expect(200)
      .expect('Content-Type', /image\/png/);
    await api().get(image).set(as(tptAdmin)).expect(403);
    await api().get(`${settings}/branches/${ids.KKP}/photo`).set(as(admin)).expect(400);
    const branches = (await get(admin, '/report-card-settings/branches')).body;
    expect(branches).toContainEqual({
      branchId: ids.KKP,
      name: 'KKP',
      hasSignature: true,
      hasStamp: false,
    });
    // The Branch admin role has no evaluation settings.
    await get(tptAdmin, '/report-card-settings/branches', 403);
  });

  it('keeps remarks per student, for those who may enter marks there', async () => {
    const path = `/api/v1/exams/${ids.ANNUAL}/remarks`;
    const body = {
      sectionId: ids.A,
      entries: [{ studentId: ids.Anil, remark: 'Works hard' }],
    };
    await api().put(path).set(as(admin)).send(body).expect(200);
    await api().put(path).set(as(tptAdmin)).send(body).expect(403);
    await api().put(path).set(as(other)).send(body).expect(404);
    const list = await get(admin, `/exams/${ids.ANNUAL}/remarks?sectionId=${ids.A}`);
    expect(list.body.students.map((s: { remark: string | null }) => s.remark)).toEqual([
      'Works hard',
      null,
    ]);
    await get(other, `/exams/${ids.ANNUAL}/remarks?sectionId=${ids.A}`, 404);
  });

  it('makes the cards and the preview as PDFs', async () => {
    const at = (path: string) => api().get(`/api/v1${path}`).set(as(admin));
    await pdf(at(`/exams/${ids.ANNUAL}/report-cards/${ids.Anil}`));
    await pdf(at(`/exams/${ids.ANNUAL}/consolidated-report-cards/${ids.Anil}`));
    await pdf(at(`/exams/${ids.ANNUAL}/consolidated-report-cards?to=2026-07-31`));
    await get(admin, `/exams/${ids.ANNUAL}/consolidated-report-cards?to=2026-06-30`, 400);
    await get(admin, `/exams/${ids.FA1}/consolidated-report-cards`, 400);
    await get(other, `/exams/${ids.ANNUAL}/consolidated-report-cards`, 404);
    for (const card of ['REPORT_CARD', 'CONSOLIDATED', 'PROGRESS']) {
      await pdf(
        api()
          .post('/api/v1/report-card-settings/preview')
          .set(as(admin))
          .send({ title: 'Try', primaryColor: '#0f766e', card }),
      );
    }
    await post(admin, '/report-card-settings/preview', { primaryColor: 'red' }, 400);
  });

  it('gives each type of organization its own reports', async () => {
    expect((await get(admin, '/report-card-settings')).body.reports.consolidated).toBe(true);
    expect((await get(degree, '/report-card-settings')).body.reports).toEqual({
      reportCard: true,
      internalExams: true,
      consolidated: false,
      progressReport: false,
    });
    await post(degree, '/report-card-settings/preview', { card: 'PROGRESS' }, 403);
  });

  it('is locked part by part, and then shown to the parent', async () => {
    const lock = (id: string, status = 200) => post(admin, `/exams/${id}/lock`, {}, status);
    await lock(ids.ANNUAL, 400);
    await lock(ids.INT);
    await lock(ids.FA1);
    await lock(ids.ANNUAL);
    await post(admin, `/exams/${ids.INT}/unlock`, {}, 400);
    await api().delete(`/api/v1/exams/${ids.FA1}`).set(as(admin)).expect(400);

    const profile = await get(admin, `/students/${ids.Anil}`);
    await post(admin, `/students/${ids.Anil}/portal-access`, {
      for: 'GUARDIAN',
      guardianId: profile.body.guardians[0].guardian.id,
      email: 'anil.parent@rc.test',
      password: 'Portal@12345',
    });
    const parent = await loginUser(app, 'anil.parent@rc.test', 'Portal@12345');
    const base = `/portal/students/${ids.Anil}/exams/${ids.ANNUAL}`;
    expect((await get(parent, base)).body.exam.consolidated).toBe(true);
    await pdf(api().get(`/api/v1${base}/consolidated-report-card`).set(as(parent)));
    await get(
      parent,
      `/portal/students/${ids.Bhavya}/exams/${ids.ANNUAL}/consolidated-report-card`,
      404,
    );
  });
});
