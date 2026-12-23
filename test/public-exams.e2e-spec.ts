/**
 * Public exams and progress reports (ADR-0042) over HTTP: the usual +2 public exams, a sheet of
 * Jr and Sr IPE results checked and saved, the overall percentage, the progress report with the
 * CPI (data and PDF), and the marks report. Also: another organization and another branch's
 * admin see none of it.
 *
 * Organization "pub" (Intermediate): branches KKP (section A: Anil PUB1, Bhavya PUB2) and TPT
 * (section B: Charan PUB3).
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
  setUpIntermediate,
} from './helpers';

describe('Public exams and progress reports', () => {
  let app: INestApplication;
  let admin: string;
  let tptAdmin: string;
  let other: string;
  const ids: Record<string, string> = {};
  const api = () => request(app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const upload = (token: string, type: string, rows: object[], dryRun = false) =>
    api()
      .post('/api/v1/public-exam-results/upload')
      .set(as(token))
      .send({ typeId: ids[type], academicYearId: ids.YEAR, dryRun, rows });

  beforeAll(async () => {
    app = await createTestApp();
    const superAdmin = await loginSuperAdmin(app);
    const modules = ['academic', 'students', 'attendance', 'evaluation'];
    const orgId = await createOrganization(app, superAdmin, 'pub', 'admin@pub.test', {
      branches: [
        { name: 'KKP', code: 'KKP' },
        { name: 'TPT', code: 'TPT' },
      ],
      modules,
    });
    await createOrganization(app, superAdmin, 'pub-other', 'admin@pub-other.test', { modules });
    admin = await loginUser(app, 'admin@pub.test', 'Admin@12345');
    other = await loginUser(app, 'admin@pub-other.test', 'Admin@12345');
    ids.YEAR = await createYear(app, admin, '2026-27', '2026-06-01', '2027-03-31', true);
    for (const [branch, section] of [
      ['KKP', 'A'],
      ['TPT', 'B'],
    ]) {
      ids[branch] = await branchId(app, superAdmin, orgId, branch);
      const sections = await setUpIntermediate(app, admin, ids[branch], {
        groups: ['MPC'],
        sections: [{ under: ['JR', 'MPC', 'REG'], name: `Section ${section}`, code: section }],
      });
      ids[section] = sections[section];
    }
    ids.JR_MPC = await classId(app, admin, ['JR', 'MPC']);

    const roles = await api().get('/api/v1/roles').set(as(admin)).expect(200);
    const branchAdmin = roles.body.find((r: { name: string }) => r.name === 'Branch admin').id;
    await api()
      .post('/api/v1/users')
      .set(as(admin))
      .send({
        name: 'TPT Admin',
        email: 'tpt@pub.test',
        password: 'Staff@12345',
        roles: [{ roleId: branchAdmin, branchId: ids.TPT }],
      })
      .expect(201);
    tptAdmin = await loginUser(app, 'tpt@pub.test', 'Staff@12345');

    for (const [code, name] of [
      ['PHY', 'Physics'],
      ['MAT', 'Maths'],
    ]) {
      const s = await api().post('/api/v1/subjects').set(as(admin)).send({ code, name });
      ids[code] = s.body.id;
    }
    for (const [name, admissionNo, branch, section] of [
      ['Anil', 'PUB1', 'KKP', 'A'],
      ['Bhavya', 'PUB2', 'KKP', 'A'],
      ['Charan', 'PUB3', 'TPT', 'B'],
    ]) {
      const s = await api()
        .post('/api/v1/students')
        .set(as(admin))
        .send({
          branchId: ids[branch],
          admissionNo,
          admissionDate: '2026-06-10',
          fullName: name,
          dateOfBirth: '2010-01-01',
          gender: 'MALE',
          enrolment: { academicYearId: ids.YEAR, classId: ids[section], rollNo: '1' + admissionNo },
          guardians: [{ fullName: `${name} parent`, relation: 'FATHER', phone: '9876543210' }],
        })
        .expect(201);
      ids[name] = s.body.id;
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('adds the usual public exams once, for this organization only', async () => {
    const added = await api().post('/api/v1/public-exam-types/usual').set(as(admin)).expect(201);
    expect(added.body.added).toContain('Jr Inter IPE');
    const again = await api().post('/api/v1/public-exam-types/usual').set(as(admin)).expect(201);
    expect(again.body.added).toEqual([]);
    const types = await api().get('/api/v1/public-exam-types').set(as(admin)).expect(200);
    for (const t of types.body) ids[t.code] = t.id;
    const theirs = await api().get('/api/v1/public-exam-types').set(as(other)).expect(200);
    expect(theirs.body).toEqual([]);
    await api()
      .patch(`/api/v1/public-exam-types/${ids['JR-IPE']}`)
      .set(as(other))
      .send({ name: 'Mine' })
      .expect(404);
    // The exams belong to the whole organization, not to a branch.
    await api().post('/api/v1/public-exam-types/usual').set(as(tptAdmin)).expect(403);
  });

  it('checks a sheet, saves the valid rows and gives the reasons of the others', async () => {
    const rows = [
      {
        Admission: '',
        'Admission No': 'PUB1',
        'Hall Ticket': 'H1',
        SAN: 95,
        ENG: 90,
        M1A: 70,
        M1B: 72,
        PHY: 55,
        CHE: 58,
        Total: 440,
        Grade: 'A',
        Result: 'PASS',
      },
      { Admission: '', 'Admission No': 'PUB2', 'Hall Ticket': 'H2', SAN: 950, ENG: 90 },
      { Admission: '', 'Admission No': 'NOBODY', SAN: 50 },
      {
        Admission: '',
        'Admission No': 'PUB3',
        'Hall Ticket': 'H3',
        SAN: 80,
        ENG: 'AB',
        M1A: 40,
        M1B: 41,
        PHY: 30,
        CHE: 31,
      },
    ].map(({ Admission: _a, ...r }) => r);
    const check = await upload(admin, 'JR-IPE', rows, true).expect(200);
    expect(check.body).toMatchObject({ totalRows: 4, readyRows: 2, saved: 0 });
    expect(check.body.excluded.map((e: { row: number }) => e.row)).toEqual([3, 4]);
    const none = await api().get('/api/v1/public-exam-results').set(as(admin)).expect(200);
    expect(none.body.total).toBe(0);

    const saved = await upload(admin, 'JR-IPE', rows).expect(200);
    expect(saved.body).toMatchObject({ saved: 2, replaced: 0 });
    // Again: replaced, not doubled.
    const again = await upload(admin, 'JR-IPE', rows).expect(200);
    expect(again.body).toMatchObject({ saved: 2, replaced: 2 });

    const list = await api()
      .get('/api/v1/public-exam-results?search=pub3')
      .set(as(admin))
      .expect(200);
    expect(list.body.items).toHaveLength(1);
    // English: absent. Total = what was written, out of the papers on the sheet.
    expect(list.body.items[0]).toMatchObject({ hallTicket: 'H3', total: 222, maxTotal: 470 });
  });

  it('keeps branches and organizations apart', async () => {
    const tpt = await api().get('/api/v1/public-exam-results').set(as(tptAdmin)).expect(200);
    expect(tpt.body.items.map((r: { hallTicket: string }) => r.hallTicket)).toEqual(['H3']);
    const theirs = await api().get('/api/v1/public-exam-results').set(as(other)).expect(200);
    expect(theirs.body.total).toBe(0);
    await upload(other, 'JR-IPE', [{ admissionNo: 'PUB1', SAN: 1 }]).expect(404);
    const all = await api().get('/api/v1/public-exam-results?search=H1').set(as(admin)).expect(200);
    await api()
      .delete(`/api/v1/public-exam-results/${all.body.items[0].id}`)
      .set(as(tptAdmin))
      .expect(404);
    await api().get(`/api/v1/progress-reports/${ids.Anil}`).set(as(tptAdmin)).expect(403);
    await api().get(`/api/v1/progress-reports/${ids.Anil}`).set(as(other)).expect(404);
    const report = await api()
      .post('/api/v1/marks-report')
      .set(as(other))
      .send({
        studentIds: [ids.Anil],
        examTypeIds: [ids.YEAR],
        from: '2026-06-01',
        to: '2026-12-31',
      })
      .expect(200);
    expect(report.body).toEqual({ exams: [], students: [] });
  });

  it('shows the CPI, class figures and overall percentage in the progress report', async () => {
    await upload(admin, 'SR-IPE', [{ admissionNo: 'PUB1', Total: 500, 'M.M': 530 }]).expect(200);
    const type = await api()
      .post('/api/v1/exam-types')
      .set(as(admin))
      .send({
        name: 'JEE Main',
        code: 'MAINS',
        negativeMarks: true,
        subjects: ['PHY', 'MAT'].map((code) => ({ subjectId: ids[code], maxMarks: 100 })),
      })
      .expect(201);
    ids.MAINS = type.body.id;
    for (const [name, day, anil, bhavya] of [
      ['Mains 1', '2026-07-05', 80, 40],
      ['Mains 2', '2026-07-12', 60, 70],
    ] as const) {
      const exam = await api()
        .post('/api/v1/exams')
        .set(as(admin))
        .send({
          examTypeId: ids.MAINS,
          academicYearId: ids.YEAR,
          name,
          classId: ids.JR_MPC,
          startsOn: day,
          endsOn: day,
        })
        .expect(201);
      await api()
        .post(`/api/v1/exams/${exam.body.id}/marks/upload`)
        .set(as(admin))
        .send({
          fileName: 'm.csv',
          rows: [
            { ADM_No: 'PUB1', PHY: anil, MAT: anil },
            { ADM_No: 'PUB2', PHY: bhavya, MAT: bhavya },
          ],
        })
        .expect((r) => expect([200, 201]).toContain(r.status));
    }
    const res = await api().get(`/api/v1/progress-reports/${ids.Anil}`).set(as(admin)).expect(200);
    const [mains] = res.body.examTypes;
    expect(mains.exams).toMatchObject([
      { name: 'Mains 1', total: 160, percentage: 80, rank: 1, cpi: 80 },
      { name: 'Mains 2', total: 120, percentage: 60, rank: 2, cpi: 70 },
    ]);
    expect(mains.exams[0].classFigures).toEqual({
      students: 2,
      averageTotal: 120,
      topFive: [160, 80],
    });
    // 440 / 470 and 500 / 530.
    expect(res.body.publicExams.overall).toEqual({ total: 940, maxTotal: 1000, percentage: 94 });

    const pdf = await api()
      .get(`/api/v1/progress-reports/${ids.Anil}/pdf?from=2026-07-01&to=2026-07-31`)
      .set(as(admin))
      .expect(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    await api()
      .get(`/api/v1/progress-reports?sectionId=${ids.A}&academicYearId=${ids.YEAR}`)
      .set(as(admin))
      .expect(200)
      .expect('content-type', /pdf/);
  });

  it('gives the marks report of chosen students', async () => {
    const res = await api()
      .post('/api/v1/marks-report')
      .set(as(admin))
      .send({
        studentIds: [ids.Bhavya, ids.Anil, ids.Charan],
        examTypeIds: [ids.MAINS],
        from: '2026-07-01',
        to: '2026-07-31',
      })
      .expect(200);
    expect(res.body.exams.map((e: { name: string }) => e.name)).toEqual(['Mains 1', 'Mains 2']);
    expect(res.body.students).toMatchObject([
      { admissionNo: 'PUB1', attended: 2, absent: 0 },
      { admissionNo: 'PUB2', attended: 2, absent: 0 },
      { admissionNo: 'PUB3', attended: 0, absent: 2 },
    ]);
  });
});
