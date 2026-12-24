/**
 * Intermediate (+2) exams (ADR-0041): an exam type with a pattern and negative marks, an exam
 * made from the pattern, an old-style mark sheet with negative marks and extra columns, results
 * without pass marks and with subject ranks. Also: the pattern is kept apart from another
 * organization (row security on exam_type_subjects).
 *
 * Organization "evi" (Intermediate): branch KKP, section Junior > MPC > Regular > A. Students
 * Anil, Bhavya, Charan. Subjects PHY, CHE, MAT.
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

describe('Evaluation for intermediate colleges', () => {
  let app: INestApplication;
  let admin: string;
  let other: string;
  const ids: Record<string, string> = {};
  const api = () => request(app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    app = await createTestApp();
    const superAdmin = await loginSuperAdmin(app);
    const orgId = await createOrganization(app, superAdmin, 'evi', 'admin@evi.test', {
      branches: [{ name: 'KKP', code: 'KKP' }],
      modules: ['academic', 'students', 'evaluation'],
    });
    await createOrganization(app, superAdmin, 'evi-other', 'admin@evi-other.test', {
      modules: ['academic', 'students', 'evaluation'],
    });
    admin = await loginUser(app, 'admin@evi.test', 'Admin@12345');
    other = await loginUser(app, 'admin@evi-other.test', 'Admin@12345');
    ids.KKP = await branchId(app, superAdmin, orgId, 'KKP');
    const sections = await setUpIntermediate(app, admin, ids.KKP, {
      groups: ['MPC'],
      sections: [{ under: ['JR', 'MPC', 'REG'], name: 'Section A', code: 'A' }],
    });
    ids.A = sections.A;
    ids.JR_MPC = await classId(app, admin, ['JR', 'MPC']);
    ids.YEAR = await createYear(app, admin, '2026-27', '2026-06-01', '2027-03-31', true);
    for (const [code, name] of [
      ['PHY', 'Physics'],
      ['CHE', 'Chemistry'],
      ['MAT', 'Maths'],
    ]) {
      const s = await api()
        .post('/api/v1/subjects')
        .set(as(admin))
        .send({ code, name })
        .expect(201);
      ids[code] = s.body.id;
    }
    for (const [name, admissionNo, roll] of [
      ['Anil', 'EVI1', '1'],
      ['Bhavya', 'EVI2', '2'],
      ['Charan', 'EVI3', '3'],
    ]) {
      await api()
        .post('/api/v1/students')
        .set(as(admin))
        .send({
          branchId: ids.KKP,
          admissionNo,
          admissionDate: '2026-06-10',
          fullName: name,
          dateOfBirth: '2010-01-01',
          gender: 'MALE',
          enrolment: { academicYearId: ids.YEAR, classId: ids.A, rollNo: roll },
          guardians: [{ fullName: `${name} parent`, relation: 'FATHER', phone: '9876543210' }],
        })
        .expect(201);
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('keeps a pattern on an exam type, with negative marks and no pass marks', async () => {
    const res = await api()
      .post('/api/v1/exam-types')
      .set(as(admin))
      .send({
        name: 'JEE Main',
        code: 'MAINS',
        negativeMarks: true,
        subjects: ['PHY', 'CHE', 'MAT'].map((code) => ({ subjectId: ids[code], maxMarks: 100 })),
      })
      .expect(201);
    ids.MAINS = res.body.id;
    const list = await api().get('/api/v1/exam-types').set(as(admin)).expect(200);
    expect(list.body.find((t: { code: string }) => t.code === 'MAINS')).toMatchObject({
      negativeMarks: true,
      subjects: [
        { code: 'PHY', maxMarks: 100, passMarks: null },
        { code: 'CHE', maxMarks: 100, passMarks: null },
        { code: 'MAT', maxMarks: 100, passMarks: null },
      ],
    });
    // Another organization sees none of it, and can't use the subjects.
    const theirs = await api().get('/api/v1/exam-types').set(as(other)).expect(200);
    expect(theirs.body).toEqual([]);
    await api()
      .post('/api/v1/exam-types')
      .set(as(other))
      .send({ name: 'X', code: 'X', subjects: [{ subjectId: ids.PHY, maxMarks: 100 }] })
      .expect(400);
  });

  it('makes an exam from the pattern, takes an old sheet with negative marks, ranks subjects', async () => {
    const exam = await api()
      .post('/api/v1/exams')
      .set(as(admin))
      .send({
        examTypeId: ids.MAINS,
        academicYearId: ids.YEAR,
        name: 'Mains 1',
        classId: ids.JR_MPC,
        startsOn: '2026-07-05',
        endsOn: '2026-07-05',
      })
      .expect(201);
    ids.EXAM = exam.body.id;
    const got = await api().get(`/api/v1/exams/${ids.EXAM}`).set(as(admin)).expect(200);
    expect(got.body.negativeMarks).toBe(true);
    expect(got.body.subjects.map((s: { code: string }) => s.code)).toEqual(['PHY', 'CHE', 'MAT']);

    const sheet = [
      {
        ADM_No: 'EVI1',
        branch_code: 'KKP',
        stream_sec: 'MPC-A',
        'Physics Marks': '-4',
        'Physics Out Of': '100',
        'Physics Rank': '3',
        Chemistry: '40',
        Maths: '60',
        total: '96',
        total_rank: '2',
        percent: '32',
      },
      { ADM_No: 'EVI2', 'Physics Marks': '50', Chemistry: '30', Maths: 'A' },
      { ADM_No: 'EVI3', 'Physics Marks': '-120', Chemistry: '1', Maths: '1' },
    ];
    const upload = await api()
      .post(`/api/v1/exams/${ids.EXAM}/marks/upload`)
      .set(as(admin))
      .send({ fileName: 'mains1.csv', rows: sheet })
      .expect(200);
    expect(upload.body).toMatchObject({ readyRows: 2, saved: 6, unknownColumns: [] });
    expect(upload.body.excluded[0].reasons).toEqual([
      'PHY -120 is below the lowest possible mark of -100',
    ]);

    const results = await api().get(`/api/v1/exams/${ids.EXAM}/results`).set(as(admin)).expect(200);
    const row = (name: string) =>
      results.body.students.find((s: { fullName: string }) => s.fullName === name);
    expect(row('Anil')).toMatchObject({ total: 96, result: 'COMPLETE', examRank: 1 });
    expect(row('Anil').subjectRanks).toEqual({ [ids.PHY]: 2, [ids.CHE]: 1, [ids.MAT]: 1 });
    // Absent in a subject without pass marks: no FAIL, counted as 0.
    expect(row('Bhavya')).toMatchObject({ total: 80, result: 'COMPLETE', examRank: 2 });
    expect(results.body.summary).toMatchObject({ passed: 0, failed: 0, complete: 2 });

    // The overview: no pass %, weakest subjects by average %.
    const overview = await api()
      .get(`/api/v1/exams/${ids.EXAM}/overview`)
      .set(as(admin))
      .expect(200);
    expect(overview.body.everything).toMatchObject({
      passPercentage: null,
      complete: 2,
      incomplete: 1,
    });
    expect(overview.body.weakSubjects.map((w: { code: string }) => w.code)).toEqual([
      'PHY',
      'MAT',
      'CHE',
    ]);

    // Negative marks can't be switched off now.
    await api()
      .patch(`/api/v1/exams/${ids.EXAM}`)
      .set(as(admin))
      .send({ negativeMarks: false })
      .expect(400);
  });
});
