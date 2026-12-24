/**
 * The independent, multi-tenant Attendance module (ADR-0039): settings per organization and
 * branch, periods, working-day exceptions, bulk marking, history, staff check-in, leave, CSV
 * import, biometric devices (JSON and iclock), shifts and the merge rule, alerts, reports and
 * exports, dashboards, the super admin overview, and isolation between organizations and
 * branches.
 *
 * Organization "am" (Intermediate, no weekly off days): branches KKP and AMP. Sections A and B
 * at KKP, A at AMP. Students: Anil, Bhavya, Chitra, Dinesh in KKP A; Eswar in KKP B; Farah in
 * AMP A. Ravi = Branch admin of KKP; Jaya = Junior faculty at KKP; Sita = Branch admin of AMP;
 * Devi = Director (whole organization).
 * Organization "am-other" has its own section and student, to prove isolation.
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  branchId,
  createOrganization,
  createTestApp,
  createYear,
  loginSuperAdmin,
  loginUser,
  setUpIntermediate,
} from './helpers';

const TZ = 'Asia/Kolkata';

/** "YYYY-MM-DD", `days` days before today in India (the organization's default time zone). */
function day(daysAgo: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

/** An ISO time on a day, India time, e.g. at(0, '09:30') = today 09:30 IST. */
function at(daysAgo: number, time: string): string {
  return `${day(daysAgo)}T${time}:00+05:30`;
}

describe('Attendance module (ADR-0039)', () => {
  let app: INestApplication;
  let superAdmin: string;
  let orgId: string;
  let otherOrgId: string;
  let admin: string;
  let other: string;
  let ravi: string;
  let jaya: string;
  let sita: string;
  let devi: string;
  const ids: Record<string, string> = {};
  const api = () => request(app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const kkpA = () => ['Anil', 'Bhavya', 'Chitra', 'Dinesh'].map((n) => ids[n]);
  const entries = (status: string, students = kkpA()) =>
    students.map((studentId) => ({ studentId, status }));

  async function admit(
    token: string,
    branch: string,
    section: string,
    year: string,
    name: string,
    no: string,
  ) {
    const res = await api()
      .post('/api/v1/students')
      .set(as(token))
      .send({
        branchId: branch,
        admissionNo: no,
        admissionDate: day(150),
        fullName: name,
        dateOfBirth: '2010-01-01',
        gender: 'MALE',
        enrolment: { academicYearId: year, classId: section, rollNo: no.slice(-1) },
        guardians: [
          {
            fullName: `${name}'s parent`,
            relation: 'FATHER',
            phone: '9876543210',
            isPrimary: true,
          },
        ],
      });
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    return res.body.id as string;
  }

  beforeAll(async () => {
    app = await createTestApp();
    superAdmin = await loginSuperAdmin(app);
    orgId = await createOrganization(app, superAdmin, 'attmod', 'admin@attmod.test', {
      branches: [
        { name: 'KKP', code: 'KKP' },
        { name: 'AMP', code: 'AMP' },
      ],
      modules: ['academic', 'students', 'attendance', 'portal'],
    });
    otherOrgId = await createOrganization(
      app,
      superAdmin,
      'attmod-other',
      'admin@attmod-other.test',
      {
        modules: ['academic', 'students', 'attendance'],
      },
    );
    admin = await loginUser(app, 'admin@attmod.test', 'Admin@12345');
    other = await loginUser(app, 'admin@attmod-other.test', 'Admin@12345');

    for (const token of [admin, other]) {
      await api().put('/api/v1/calendar/weekly-off').set(as(token)).send({ days: [] }).expect(200);
    }
    for (const code of ['KKP', 'AMP']) {
      ids[code] = await branchId(app, superAdmin, orgId, code);
      const sections = await setUpIntermediate(app, admin, ids[code], {
        groups: ['MPC'],
        sections: [
          { under: ['JR', 'MPC', 'REG'], name: 'Section A', code: 'A' },
          ...(code === 'KKP'
            ? [{ under: ['JR', 'MPC', 'REG'], name: 'Section B', code: 'B' }]
            : []),
        ],
      });
      ids[`${code}_A`] = sections.A;
      if (sections.B) ids.KKP_B = sections.B;
    }
    ids.YEAR = await createYear(app, admin, 'This year', day(200), day(-100), true);
    for (const [name, no] of [
      ['Anil', 'AM1'],
      ['Bhavya', 'AM2'],
      ['Chitra', 'AM3'],
      ['Dinesh', 'AM4'],
    ]) {
      ids[name] = await admit(admin, ids.KKP, ids.KKP_A, ids.YEAR, name, no);
    }
    ids.Eswar = await admit(admin, ids.KKP, ids.KKP_B, ids.YEAR, 'Eswar', 'AM5');
    ids.Farah = await admit(admin, ids.AMP, ids.AMP_A, ids.YEAR, 'Farah', 'AM6');

    // The other organization: a branch, a section and a student of its own.
    ids.OTHER_BRANCH = await branchId(app, superAdmin, otherOrgId, 'MAIN');
    const otherSections = await setUpIntermediate(app, other, ids.OTHER_BRANCH, {
      groups: ['MPC'],
      sections: [{ under: ['JR', 'MPC', 'REG'], name: 'Section A', code: 'A' }],
    });
    ids.OTHER_A = otherSections.A;
    ids.OTHER_YEAR = await createYear(app, other, 'This year', day(200), day(-100), true);
    ids.Zoya = await admit(other, ids.OTHER_BRANCH, ids.OTHER_A, ids.OTHER_YEAR, 'Zoya', 'OT1');

    const roles = await api().get('/api/v1/roles').set(as(admin));
    const role = (name: string) => roles.body.find((r: { name: string }) => r.name === name).id;
    for (const [email, roleName, branch] of [
      ['ravi@am.test', 'Branch admin', ids.KKP],
      ['jaya@am.test', 'Junior faculty', ids.KKP],
      ['sita@am.test', 'Branch admin', ids.AMP],
      ['devi@am.test', 'Director', null],
    ] as const) {
      const res = await api()
        .post('/api/v1/users')
        .set(as(admin))
        .send({
          name: email.split('@')[0],
          email,
          password: 'Password@123',
          roles: [{ roleId: role(roleName), ...(branch ? { branchId: branch } : {}) }],
        })
        .expect(201);
      ids[email.split('@')[0]] = res.body.id;
    }
    ravi = await loginUser(app, 'ravi@am.test', 'Password@123');
    jaya = await loginUser(app, 'jaya@am.test', 'Password@123');
    sita = await loginUser(app, 'sita@am.test', 'Password@123');
    devi = await loginUser(app, 'devi@am.test', 'Password@123');
  }, 120_000);

  afterAll(async () => {
    await app.close();
  });

  // --- Settings ------------------------------------------------------------------------------

  describe('settings per organization and branch', () => {
    it('a new organization works with the defaults', async () => {
      const res = await api().get('/api/v1/attendance/settings').set(as(admin)).expect(200);
      expect(res.body.effective).toMatchObject({
        markingMode: 'DAILY',
        lockDays: 7,
        threshold: 75,
        alertChannels: ['APP'],
        mergeRule: 'MANUAL_WINS',
        timeZone: TZ,
      });
    });

    it('a branch overrides some rules; the rest come from the organization', async () => {
      await api()
        .put('/api/v1/attendance/settings')
        .set(as(admin))
        .send({ threshold: 80, alertChannels: ['APP', 'SMS'] })
        .expect(200);
      const res = await api()
        .put('/api/v1/attendance/settings')
        .set(as(sita))
        .send({ branchId: ids.AMP, lockDays: 3 })
        .expect(200);
      expect(res.body).toMatchObject({ lockDays: 3, threshold: 80, alertChannels: ['APP', 'SMS'] });
      const kkp = await api()
        .get(`/api/v1/attendance/settings?branchId=${ids.KKP}`)
        .set(as(ravi))
        .expect(200);
      expect(kkp.body.effective).toMatchObject({ lockDays: 7, threshold: 80 });
    });

    it("a branch admin can't change another branch or the organization", async () => {
      await api()
        .put('/api/v1/attendance/settings')
        .set(as(sita))
        .send({ branchId: ids.KKP, lockDays: 1 })
        .expect(403);
      await api()
        .put('/api/v1/attendance/settings')
        .set(as(sita))
        .send({ lockDays: 1 })
        .expect(403);
    });

    it("another organization can't see or change this organization's branch settings", async () => {
      await api().get(`/api/v1/attendance/settings?branchId=${ids.KKP}`).set(as(other)).expect(404);
      await api()
        .put('/api/v1/attendance/settings')
        .set(as(other))
        .send({ branchId: ids.KKP, lockDays: 1 })
        .expect(404);
    });
  });

  // --- Calendar ------------------------------------------------------------------------------

  describe('working-day exceptions', () => {
    it('a day can be taken out of attendance at one branch only', async () => {
      const set = await api()
        .put('/api/v1/attendance/working-days')
        .set(as(ravi))
        .send({ branchId: ids.KKP, date: day(6), working: false, note: 'Sports day' })
        .expect(200);
      const roster = await api()
        .get(`/api/v1/attendance/roster?classId=${ids.KKP_A}&date=${day(6)}`)
        .set(as(jaya))
        .expect(200);
      expect(roster.body.blocked).toBe('Not a working day: Sports day');
      const amp = await api()
        .get(`/api/v1/attendance/roster?classId=${ids.AMP_A}&date=${day(6)}`)
        .set(as(sita))
        .expect(200);
      expect(amp.body.blocked).toBeNull();
      await api()
        .delete(`/api/v1/attendance/working-days/${set.body.id}`)
        .set(as(sita))
        .expect(403);
      await api()
        .delete(`/api/v1/attendance/working-days/${set.body.id}`)
        .set(as(other))
        .expect(404);
    });

    it('an extra working day wins over a weekly off day', async () => {
      const weekday = new Date(`${day(4)}T00:00:00Z`).getUTCDay();
      await api()
        .put(`/api/v1/attendance/settings`)
        .set(as(ravi))
        .send({ branchId: ids.KKP, weeklyOffDays: [weekday] })
        .expect(200);
      const off = await api()
        .get(`/api/v1/attendance/calendar?branchId=${ids.KKP}&from=${day(4)}&to=${day(4)}`)
        .set(as(jaya))
        .expect(200);
      expect(off.body.days[0]).toMatchObject({ working: false });
      await api()
        .put('/api/v1/attendance/working-days')
        .set(as(ravi))
        .send({ branchId: ids.KKP, date: day(4), working: true, note: 'Make-up day' })
        .expect(200);
      const on = await api()
        .get(`/api/v1/attendance/calendar?branchId=${ids.KKP}&from=${day(4)}&to=${day(4)}`)
        .set(as(jaya))
        .expect(200);
      expect(on.body.days[0]).toMatchObject({ working: true });
      // Back to the organization's week (no days off) for the rest of the tests.
      await api()
        .put('/api/v1/attendance/settings')
        .set(as(ravi))
        .send({ branchId: ids.KKP, weeklyOffDays: [] })
        .expect(200);
    });
  });

  // --- Marking ---------------------------------------------------------------------------------

  describe('marking, bulk marking, history', () => {
    it('bulk marking marks the unmarked sections and skips the rest', async () => {
      await api()
        .post('/api/v1/attendance/markings')
        .set(as(jaya))
        .send({
          classId: ids.KKP_B,
          date: day(1),
          entries: [{ studentId: ids.Eswar, status: 'ABSENT' }],
        })
        .expect(200);
      const res = await api()
        .post('/api/v1/attendance/markings/bulk')
        .set(as(jaya))
        .send({ date: day(1), classIds: [ids.KKP_A, ids.KKP_B], status: 'PRESENT' })
        .expect(200);
      expect(res.body.marked).toBe(4);
      expect(
        res.body.sections.find((s: { classId: string }) => s.classId === ids.KKP_B),
      ).toMatchObject({
        skipped: 'Already marked',
      });
      // A section of another branch: not hers.
      await api()
        .post('/api/v1/attendance/markings/bulk')
        .set(as(jaya))
        .send({ date: day(1), classIds: [ids.AMP_A], status: 'PRESENT' })
        .expect(403);
    });

    it('every version of a record is kept, with who and why', async () => {
      await api()
        .post('/api/v1/attendance/markings')
        .set(as(ravi))
        .send({
          classId: ids.KKP_A,
          date: day(1),
          entries: entries('PRESENT').map((e) =>
            e.studentId === ids.Anil ? { ...e, status: 'ABSENT' } : e,
          ),
          reason: 'Teacher marked the wrong row',
        })
        .expect(200);
      const history = await api()
        .get(`/api/v1/attendance/history?studentId=${ids.Anil}&date=${day(1)}`)
        .set(as(jaya))
        .expect(200);
      expect(history.body.versions).toHaveLength(2);
      expect(history.body.versions[0]).toMatchObject({
        status: 'ABSENT',
        current: true,
        reason: 'Teacher marked the wrong row',
        by: 'ravi',
      });
      expect(history.body.versions[1]).toMatchObject({ status: 'PRESENT', current: false });
      await api()
        .get(`/api/v1/attendance/history?studentId=${ids.Anil}&date=${day(1)}`)
        .set(as(sita))
        .expect(404);
      await api()
        .get(`/api/v1/attendance/history?studentId=${ids.Anil}&date=${day(1)}`)
        .set(as(other))
        .expect(404);
    });
  });

  // --- Periods -------------------------------------------------------------------------------

  describe('period-wise marking', () => {
    it('a branch that marks per period works out each day from the periods', async () => {
      for (const [n, start, end] of [
        [1, '09:00', '09:45'],
        [2, '09:45', '10:30'],
      ] as const) {
        await api()
          .post('/api/v1/attendance/periods')
          .set(as(sita))
          .send({ branchId: ids.AMP, number: n, name: `Period ${n}`, startsAt: start, endsAt: end })
          .expect(201);
      }
      await api()
        .post('/api/v1/attendance/periods')
        .set(as(sita))
        .send({ branchId: ids.AMP, number: 3, name: 'Bad', startsAt: '11:00', endsAt: '10:00' })
        .expect(400);
      await api()
        .put('/api/v1/attendance/settings')
        .set(as(sita))
        .send({ branchId: ids.AMP, markingMode: 'PERIOD' })
        .expect(200);

      const whole = await api()
        .get(`/api/v1/attendance/roster?classId=${ids.AMP_A}&date=${day(0)}`)
        .set(as(sita))
        .expect(200);
      expect(whole.body.blocked).toMatch(/per period/);
      const farah = [{ studentId: ids.Farah, status: 'PRESENT' }];
      await api()
        .post('/api/v1/attendance/markings')
        .set(as(sita))
        .send({ classId: ids.AMP_A, date: day(0), period: 1, entries: farah })
        .expect(200);
      await api()
        .post('/api/v1/attendance/markings')
        .set(as(sita))
        .send({
          classId: ids.AMP_A,
          date: day(0),
          period: 2,
          entries: [{ studentId: ids.Farah, status: 'ABSENT' }],
        })
        .expect(200);
      // One of two periods attended = at least half: present for the day.
      const report = await api()
        .get(`/api/v1/students/${ids.Farah}/attendance?from=${day(0)}&to=${day(0)}`)
        .set(as(sita))
        .expect(200);
      expect(report.body.days[0]).toMatchObject({ status: 'PRESENT' });
      await api()
        .post('/api/v1/attendance/markings')
        .set(as(sita))
        .send({ classId: ids.AMP_A, date: day(0), period: 9, entries: farah })
        .expect(400);
    });

    it("periods with attendance on record can't be deleted; other organizations can't see them", async () => {
      const periods = await api()
        .get(`/api/v1/attendance/periods?branchId=${ids.AMP}`)
        .set(as(sita))
        .expect(200);
      expect(periods.body).toHaveLength(2);
      await api()
        .delete(`/api/v1/attendance/periods/${periods.body[0].id}`)
        .set(as(sita))
        .expect(400);
      await api().get(`/api/v1/attendance/periods?branchId=${ids.AMP}`).set(as(other)).expect(404);
    });
  });

  // --- Staff ---------------------------------------------------------------------------------

  describe('staff check-in and check-out', () => {
    it('staff check in once a day and check out', async () => {
      const first = await api()
        .post('/api/v1/attendance/staff/check-in')
        .set(as(jaya))
        .send({})
        .expect(200);
      expect(['PRESENT', 'LATE', 'HALF_DAY']).toContain(first.body.status);
      await api().post('/api/v1/attendance/staff/check-in').set(as(jaya)).send({}).expect(400);
      const out = await api().post('/api/v1/attendance/staff/check-out').set(as(jaya)).expect(200);
      expect(out.body.checkOut).toBeTruthy();
      const me = await api().get('/api/v1/attendance/staff/me').set(as(jaya)).expect(200);
      expect(me.body.record).toMatchObject({ branchId: ids.KKP });
    });

    it("a branch admin sees and marks their branch's staff only", async () => {
      const day0 = await api()
        .get(`/api/v1/attendance/staff?branchId=${ids.KKP}&date=${day(0)}`)
        .set(as(ravi))
        .expect(200);
      const names = day0.body.staff.map((s: { name: string }) => s.name);
      expect(names).toEqual(expect.arrayContaining(['jaya', 'ravi']));
      expect(names).not.toContain('sita');
      await api()
        .post('/api/v1/attendance/staff/markings')
        .set(as(ravi))
        .send({
          branchId: ids.KKP,
          date: day(2),
          entries: [{ userId: ids.jaya, status: 'ABSENT' }],
        })
        .expect(200);
      // Changing a past day needs a reason.
      await api()
        .post('/api/v1/attendance/staff/markings')
        .set(as(ravi))
        .send({
          branchId: ids.KKP,
          date: day(2),
          entries: [{ userId: ids.jaya, status: 'PRESENT' }],
        })
        .expect(400);
      await api()
        .post('/api/v1/attendance/staff/markings')
        .set(as(ravi))
        .send({
          branchId: ids.KKP,
          date: day(2),
          entries: [{ userId: ids.sita, status: 'PRESENT' }],
        })
        .expect(400);
      await api()
        .get(`/api/v1/attendance/staff?branchId=${ids.KKP}&date=${day(0)}`)
        .set(as(sita))
        .expect(404);
      await api()
        .get(`/api/v1/attendance/staff?branchId=${ids.KKP}&date=${day(0)}`)
        .set(as(jaya))
        .expect(403);
      await api()
        .get(`/api/v1/attendance/staff?branchId=${ids.KKP}&date=${day(0)}`)
        .set(as(other))
        .expect(404);
    });
  });

  // --- Leave ---------------------------------------------------------------------------------

  describe('leave requests', () => {
    let studentLeave: string;
    let staffLeave: string;

    it('staff ask for a student (from a letter) and for themselves', async () => {
      const s = await api()
        .post('/api/v1/attendance/leave-requests')
        .set(as(ravi))
        .send({
          person: 'STUDENT',
          studentId: ids.Dinesh,
          fromDate: day(3),
          toDate: day(-1),
          reason: 'Fever',
        })
        .expect(201);
      studentLeave = s.body.id;
      const own = await api()
        .post('/api/v1/attendance/leave-requests')
        .set(as(jaya))
        .send({ person: 'STAFF', fromDate: day(-2), toDate: day(-2), reason: 'Family function' })
        .expect(201);
      staffLeave = own.body.id;
      await api()
        .post('/api/v1/attendance/leave-requests')
        .set(as(ravi))
        .send({
          person: 'STUDENT',
          studentId: ids.Dinesh,
          fromDate: day(0),
          toDate: day(0),
          reason: 'Again',
        })
        .expect(400); // overlaps the pending request
      await api()
        .post('/api/v1/attendance/leave-requests')
        .set(as(ravi))
        .send({
          person: 'STUDENT',
          studentId: ids.Farah,
          fromDate: day(0),
          toDate: day(0),
          reason: 'x y z',
        })
        .expect(403); // a student of another branch
    });

    it('approving marks the passed working days On leave and keeps Present marks', async () => {
      await api()
        .post(`/api/v1/attendance/leave-requests/${studentLeave}/approve`)
        .set(as(sita))
        .send({})
        .expect(404); // another branch's approver
      await api()
        .post(`/api/v1/attendance/leave-requests/${studentLeave}/approve`)
        .set(as(ravi))
        .send({})
        .expect(400); // he asked for it himself
      await api()
        .post(`/api/v1/attendance/leave-requests/${studentLeave}/approve`)
        .set(as(admin))
        .send({ note: 'Letter seen' })
        .expect(200);
      const report = await api()
        .get(`/api/v1/students/${ids.Dinesh}/attendance?from=${day(3)}&to=${day(0)}`)
        .set(as(ravi))
        .expect(200);
      // Day 1 was marked Present (bulk) and stays; the others become On leave.
      const status = (d: string) =>
        report.body.days.find((x: { date: string }) => x.date === d)?.status;
      expect(status(day(1))).toBe('PRESENT');
      expect(status(day(2))).toBe('ON_LEAVE');
      expect(status(day(3))).toBe('ON_LEAVE');
      // Today's register offers On leave.
      const roster = await api()
        .get(`/api/v1/attendance/roster?classId=${ids.KKP_A}&date=${day(0)}`)
        .set(as(jaya))
        .expect(200);
      const dinesh = roster.body.students.find(
        (s: { studentId: string }) => s.studentId === ids.Dinesh,
      );
      expect(dinesh.status === 'ON_LEAVE' || dinesh.onLeave).toBe(true);
    });

    it('the staff member sees their own request; an approver decides it', async () => {
      const mine = await api()
        .get('/api/v1/attendance/leave-requests?mine=true')
        .set(as(jaya))
        .expect(200);
      expect(mine.body).toHaveLength(1);
      expect(mine.body[0]).toMatchObject({ status: 'PENDING', canCancel: true, canDecide: false });
      await api()
        .post(`/api/v1/attendance/leave-requests/${staffLeave}/reject`)
        .set(as(ravi))
        .send({ note: 'Exams that day' })
        .expect(200);
      await api()
        .post(`/api/v1/attendance/leave-requests/${staffLeave}/cancel`)
        .set(as(jaya))
        .expect(400); // no longer pending
    });

    it('another organization sees none of it', async () => {
      const list = await api().get('/api/v1/attendance/leave-requests').set(as(other)).expect(200);
      expect(list.body).toHaveLength(0);
      // The organization admin sees every branch's requests.
      const all = await api().get('/api/v1/attendance/leave-requests').set(as(admin)).expect(200);
      expect(all.body.length).toBeGreaterThanOrEqual(2);
      expect(all.body.some((r: { id: string }) => r.id === staffLeave)).toBe(true);
      await api()
        .post(`/api/v1/attendance/leave-requests/${staffLeave}/approve`)
        .set(as(other))
        .send({})
        .expect(404);
    });

    it('a parent asks for leave in the portal, for their own child only', async () => {
      const student = await api().get(`/api/v1/students/${ids.Chitra}`).set(as(admin)).expect(200);
      const guardianId =
        student.body.guardians[0].guardian?.id ?? student.body.guardians[0].guardianId;
      await api()
        .post(`/api/v1/students/${ids.Chitra}/portal-access`)
        .set(as(admin))
        .send({ for: 'GUARDIAN', guardianId, email: 'parent@am.test', password: 'Portal@12345' })
        .expect(201);
      const parent = await loginUser(app, 'parent@am.test', 'Portal@12345');
      await api()
        .post(`/api/v1/portal/students/${ids.Chitra}/leave-requests`)
        .set(as(parent))
        .send({ fromDate: day(-3), toDate: day(-3), reason: 'Wedding' })
        .expect(201);
      await api()
        .post(`/api/v1/portal/students/${ids.Anil}/leave-requests`)
        .set(as(parent))
        .send({ fromDate: day(-3), toDate: day(-3), reason: 'Wedding' })
        .expect(404);
      const portal = await api()
        .get(`/api/v1/portal/students/${ids.Chitra}/attendance?from=${day(30)}&to=${day(0)}`)
        .set(as(parent))
        .expect(200);
      expect(portal.body.leave[0]).toMatchObject({ reason: 'Wedding', status: 'PENDING' });
    });
  });

  // --- Import --------------------------------------------------------------------------------

  describe('CSV import', () => {
    const rows = () => [
      { admissionNo: 'AM1', date: day(5), status: 'P' },
      { admissionNo: 'AM2', date: day(5).split('-').reverse().join('/'), status: 'absent' },
      { admissionNo: 'AM3', date: day(5), status: 'X' },
      { admissionNo: 'AM6', date: day(5), status: 'P' }, // AMP's student
      { admissionNo: 'OT1', date: day(5), status: 'P' }, // the other organization's student
      { admissionNo: 'AM4', date: day(-1), status: 'P' }, // future
      { admissionNo: 'AM1', date: day(5), status: 'A' }, // twice
      { admissionNo: 'AM5', date: day(20), status: 'P' }, // locked for a teacher? not here: ravi may unlock
    ];

    it('checks first, then saves the valid rows and records the excluded ones', async () => {
      await api()
        .post('/api/v1/attendance/imports')
        .set(as(jaya))
        .send({ branchId: ids.KKP, fileName: 'att.csv', dryRun: true, rows: rows() })
        .expect(403); // junior faculty may not import
      const check = await api()
        .post('/api/v1/attendance/imports')
        .set(as(ravi))
        .send({ branchId: ids.KKP, fileName: 'att.csv', dryRun: true, rows: rows() })
        .expect(200);
      expect(check.body).toMatchObject({ dryRun: true, total: 8, valid: 3 });
      expect(check.body.excluded.map((e: { row: number }) => e.row)).toEqual([4, 5, 6, 7, 8]);
      const done = await api()
        .post('/api/v1/attendance/imports')
        .set(as(ravi))
        .send({ branchId: ids.KKP, fileName: 'att.csv', dryRun: false, rows: rows() })
        .expect(200);
      expect(done.body).toMatchObject({ code: 'ATT-0001', saved: 3 });
      const history = await api()
        .get(`/api/v1/attendance/history?studentId=${ids.Bhavya}&date=${day(5)}`)
        .set(as(ravi))
        .expect(200);
      expect(history.body.versions[0]).toMatchObject({ status: 'ABSENT', source: 'IMPORT' });
      const runs = await api().get('/api/v1/attendance/imports').set(as(ravi)).expect(200);
      expect(runs.body[0]).toMatchObject({ code: 'ATT-0001', rowsSaved: 3, excludedCount: 5 });
      const others = await api().get('/api/v1/attendance/imports').set(as(other)).expect(200);
      expect(others.body).toHaveLength(0);
      await api().get(`/api/v1/attendance/imports/${done.body.id}`).set(as(other)).expect(404);
    });
  });

  // --- Bandh days ----------------------------------------------------------------------------

  describe('a bandh day', () => {
    const bandh = (user: string, branch: string, date: string, reason?: string) =>
      api().post('/api/v1/attendance/bandh').set(as(user)).send({ branchId: branch, date, reason });

    it('is for who sets the working days of that branch, and follows the lock', async () => {
      await bandh(jaya, ids.KKP, day(20), 'Bandh').expect(403);
      await bandh(ravi, ids.AMP, day(20), 'Bandh').expect(403);
      await bandh(other, ids.AMP, day(20), 'Bandh').expect(404);
      await bandh(ravi, 'not-a-branch', day(20), 'Bandh').expect(400);
      await bandh(sita, ids.AMP, day(20)).expect(400);
      const res = await bandh(sita, ids.AMP, day(20), 'Bandh').expect(200);
      expect(res.body).toEqual({ markedHoliday: 1 });
    });
  });

  // --- Devices -------------------------------------------------------------------------------

  describe('biometric devices', () => {
    let key: string;
    let deviceId: string;

    it('a device is registered to a branch and its key is shown once', async () => {
      const res = await api()
        .post('/api/v1/attendance/devices')
        .set(as(ravi))
        .send({ branchId: ids.KKP, name: 'Gate 1', serialNo: 'ZK-KKP-001', kind: 'FINGERPRINT' })
        .expect(201);
      key = res.body.deviceKey;
      deviceId = res.body.id;
      expect(key).toMatch(new RegExp(`^${deviceId}\\.`));
      expect(res.body.keyHash).toBeUndefined();
      const list = await api().get('/api/v1/attendance/devices').set(as(ravi)).expect(200);
      expect(list.body[0].deviceKey).toBeUndefined();
      expect(list.body[0].keyHash).toBeUndefined();
      // The same serial number anywhere else is refused.
      await api()
        .post('/api/v1/attendance/devices')
        .set(as(other))
        .send({ branchId: ids.OTHER_BRANCH, name: 'Gate', serialNo: 'ZK-KKP-001', kind: 'FACE' })
        .expect(409);
      await api().get('/api/v1/attendance/devices').set(as(other)).expect(200).expect([]);
    });

    it("a device the server reads can't point inside the server's own network", async () => {
      const send = (pullUrl: string) =>
        api().post('/api/v1/attendance/devices').set(as(ravi)).send({
          branchId: ids.KKP,
          name: 'Gate 2',
          serialNo: 'ZK-KKP-002',
          kind: 'FACE',
          protocol: 'JSON_REST',
          pullUrl,
        });
      for (const inside of [
        'http://localhost:3102/x',
        'http://169.254.169.254/',
        'http://10.0.0.5/',
      ]) {
        await send(inside).expect(400);
      }
    });

    it('punches with a wrong key are refused', async () => {
      await api()
        .post('/api/v1/attendance/device-api/punches')
        .set('X-Device-Key', `${deviceId}.wrong`)
        .send({ punches: [{ deviceUserId: '1', punchedAt: at(0, '09:00') }] })
        .expect(401);
      await api()
        .post('/api/v1/attendance/device-api/punches')
        .send({ punches: [{ deviceUserId: '1', punchedAt: at(0, '09:00') }] })
        .expect(401);
    });

    it('unmapped punches wait; mapping the user processes them; duplicates are ignored', async () => {
      // Eswar (KKP B) isn't marked today yet. Shift: 09:00, 10 min grace.
      await api()
        .post('/api/v1/attendance/shifts')
        .set(as(ravi))
        .send({
          branchId: ids.KKP,
          name: 'Day',
          appliesTo: 'STUDENT',
          startsAt: '09:00',
          endsAt: '16:00',
          graceMinutes: 10,
          halfDayAfterMinutes: 120,
          earlyLeaveMinutes: 15,
          minFullDayMinutes: 0,
          isDefault: true,
        })
        .expect(201);
      const punches = [
        { deviceUserId: '1005', punchedAt: at(0, '09:25') },
        { deviceUserId: '1005', punchedAt: at(0, '16:05') },
      ];
      const first = await api()
        .post('/api/v1/attendance/device-api/punches')
        .set('X-Device-Key', key)
        .send({ punches })
        .expect(200);
      expect(first.body).toMatchObject({ received: 2, unmapped: 2, duplicates: 0 });
      // The device was offline and sends everything again.
      const again = await api()
        .post('/api/v1/attendance/device-api/punches')
        .set('X-Device-Key', key)
        .send({ punches })
        .expect(200);
      expect(again.body).toMatchObject({ received: 2, duplicates: 2 });
      const waiting = await api()
        .get(`/api/v1/attendance/punches?branchId=${ids.KKP}&state=UNMAPPED`)
        .set(as(ravi))
        .expect(200);
      expect(waiting.body).toHaveLength(2);

      const mapped = await api()
        .post('/api/v1/attendance/device-users')
        .set(as(ravi))
        .send({ branchId: ids.KKP, deviceUserId: '1005', person: 'STUDENT', studentId: ids.Eswar })
        .expect(201);
      expect(mapped.body.punchesProcessed).toBe(2);
      const history = await api()
        .get(`/api/v1/attendance/history?studentId=${ids.Eswar}&date=${day(0)}`)
        .set(as(ravi))
        .expect(200);
      expect(history.body.versions[0]).toMatchObject({ status: 'LATE', source: 'BIOMETRIC' });
      expect(history.body.versions[0].remark ?? '').toMatch(/Late by 25 min/);
      // Mapping a student of another branch is refused.
      await api()
        .post('/api/v1/attendance/device-users')
        .set(as(ravi))
        .send({ branchId: ids.KKP, deviceUserId: '2000', person: 'STUDENT', studentId: ids.Farah })
        .expect(400);
    });

    it("a teacher's mark wins over the device (default merge rule)", async () => {
      await api()
        .post('/api/v1/attendance/markings')
        .set(as(jaya))
        .send({
          classId: ids.KKP_B,
          date: day(0),
          entries: [{ studentId: ids.Eswar, status: 'PRESENT' }],
        })
        .expect(200);
      await api()
        .post('/api/v1/attendance/device-api/punches')
        .set('X-Device-Key', key)
        .send({ punches: [{ deviceUserId: '1005', punchedAt: at(0, '12:00') }] })
        .expect(200);
      const history = await api()
        .get(`/api/v1/attendance/history?studentId=${ids.Eswar}&date=${day(0)}`)
        .set(as(ravi))
        .expect(200);
      expect(history.body.versions[0]).toMatchObject({ status: 'PRESENT', source: 'MANUAL' });
    });

    it('staff punches fill in their day; approved leave is never overwritten', async () => {
      await api()
        .post('/api/v1/attendance/device-users')
        .set(as(ravi))
        .send({ branchId: ids.KKP, deviceUserId: '9001', person: 'STAFF', userId: ids.ravi })
        .expect(201);
      await api()
        .post('/api/v1/attendance/device-api/punches')
        .set('X-Device-Key', key)
        .send({ punches: [{ deviceUserId: '9001', punchedAt: at(1, '08:55') }] })
        .expect(200);
      const staff = await api()
        .get(`/api/v1/attendance/staff?branchId=${ids.KKP}&date=${day(1)}`)
        .set(as(ravi))
        .expect(200);
      expect(staff.body.staff.find((s: { name: string }) => s.name === 'ravi')).toMatchObject({
        status: 'PRESENT',
        source: 'BIOMETRIC',
        checkIn: '08:55',
      });
      // Dinesh is on approved leave on day 2; a punch that day changes nothing.
      await api()
        .post('/api/v1/attendance/device-users')
        .set(as(ravi))
        .send({ branchId: ids.KKP, deviceUserId: '1004', person: 'STUDENT', studentId: ids.Dinesh })
        .expect(201);
      await api()
        .post('/api/v1/attendance/device-api/punches')
        .set('X-Device-Key', key)
        .send({ punches: [{ deviceUserId: '1004', punchedAt: at(2, '09:00') }] })
        .expect(200);
      const report = await api()
        .get(`/api/v1/students/${ids.Dinesh}/attendance?from=${day(2)}&to=${day(2)}`)
        .set(as(ravi))
        .expect(200);
      expect(report.body.days[0]).toMatchObject({ status: 'ON_LEAVE', source: 'LEAVE' });
    });

    it('a device only ever reaches its own branch and organization', async () => {
      // Device user 1005 means nobody in the other organization; its device can't post here.
      const otherDevice = await api()
        .post('/api/v1/attendance/devices')
        .set(as(other))
        .send({ branchId: ids.OTHER_BRANCH, name: 'Gate', serialNo: 'ZK-OTHER-1', kind: 'FACE' })
        .expect(201);
      const res = await api()
        .post('/api/v1/attendance/device-api/punches')
        .set('X-Device-Key', otherDevice.body.deviceKey)
        .send({ punches: [{ deviceUserId: '1005', punchedAt: at(0, '13:00') }] })
        .expect(200);
      expect(res.body).toMatchObject({ unmapped: 1 });
      const punches = await api()
        .get(`/api/v1/attendance/punches?branchId=${ids.KKP}`)
        .set(as(ravi))
        .expect(200);
      expect(punches.body.every((p: { deviceId: string }) => p.deviceId === deviceId)).toBe(true);
      await api().get(`/api/v1/attendance/punches?branchId=${ids.KKP}`).set(as(other)).expect(404);
      await api().get(`/api/v1/attendance/punches?branchId=${ids.KKP}`).set(as(sita)).expect(404);
    });

    it('ZKTeco / eSSL devices push ATTLOG lines with their serial number', async () => {
      await api()
        .post('/api/v1/attendance/devices')
        .set(as(sita))
        .send({
          branchId: ids.AMP,
          name: 'AMP gate',
          serialNo: 'ESSL-AMP-1',
          kind: 'FACE',
          protocol: 'ICLOCK',
        })
        .expect(201);
      await api().get('/iclock/cdata?SN=UNKNOWN').expect(401);
      const hello = await api().get('/iclock/cdata?SN=ESSL-AMP-1&options=all').expect(200);
      expect(hello.text).toMatch(/GET OPTION FROM: ESSL-AMP-1/);
      await api()
        .post('/api/v1/attendance/device-users')
        .set(as(sita))
        .send({ branchId: ids.AMP, deviceUserId: '77', person: 'STAFF', userId: ids.sita })
        .expect(201);
      const upload = await api()
        .post('/iclock/cdata?SN=ESSL-AMP-1&table=ATTLOG&Stamp=1')
        .set('Content-Type', 'text/plain')
        .send(`77\t${day(1)} 09:03:00\t0\t1\t0\t0\n77\t${day(1)} 17:10:00\t1\t1\t0\t0\n`)
        .expect(200);
      expect(upload.text).toBe('OK: 2');
      const staff = await api()
        .get(`/api/v1/attendance/staff?branchId=${ids.AMP}&date=${day(1)}`)
        .set(as(sita))
        .expect(200);
      expect(staff.body.staff.find((s: { name: string }) => s.name === 'sita')).toMatchObject({
        checkIn: '09:03',
        checkOut: '17:10',
        source: 'BIOMETRIC',
      });
      await api().get('/iclock/getrequest?SN=ESSL-AMP-1').expect(200).expect('OK');
      // A JSON key doesn't work for an ICLOCK device, and the serial of a JSON device doesn't work here.
      await api().get('/iclock/cdata?SN=ZK-KKP-001').expect(401);
    });

    it('a new key stops the old one', async () => {
      const res = await api()
        .post(`/api/v1/attendance/devices/${deviceId}/new-key`)
        .set(as(ravi))
        .expect(200);
      await api()
        .post('/api/v1/attendance/device-api/punches')
        .set('X-Device-Key', key)
        .send({ punches: [{ deviceUserId: '1005', punchedAt: at(0, '14:00') }] })
        .expect(401);
      key = res.body.deviceKey;
      await api()
        .post('/api/v1/attendance/device-api/punches')
        .set('X-Device-Key', key)
        .send({ punches: [{ deviceUserId: '1005', punchedAt: at(0, '14:00') }] })
        .expect(200);
      await api().delete(`/api/v1/attendance/devices/${deviceId}`).set(as(ravi)).expect(400);
    });
  });

  // --- Alerts --------------------------------------------------------------------------------

  describe('low-attendance alerts', () => {
    it('students under the threshold get one alert per channel per month', async () => {
      // Anil: absent on 5 more days -> well under 80 %.
      for (const d of [2, 3, 4, 5, 6].map(day)) {
        await api()
          .post('/api/v1/attendance/imports')
          .set(as(ravi))
          .send({
            branchId: ids.KKP,
            fileName: `${d}.csv`,
            dryRun: false,
            rows: [{ admissionNo: 'AM1', date: d, status: 'A' }],
          })
          .expect((res) => {
            if (![200, 400].includes(res.status)) throw new Error(JSON.stringify(res.body));
          });
      }
      await api().post('/api/v1/attendance/alerts/run').set(as(jaya)).expect(403);
      const run = await api()
        .post(`/api/v1/attendance/alerts/run?branchId=${ids.KKP}`)
        .set(as(ravi))
        .expect(200);
      expect(run.body.alerts).toBeGreaterThanOrEqual(2); // APP and SMS for Anil
      const again = await api()
        .post(`/api/v1/attendance/alerts/run?branchId=${ids.KKP}`)
        .set(as(ravi))
        .expect(200);
      expect(again.body.alerts).toBe(0);
      const alerts = await api().get('/api/v1/attendance/alerts').set(as(ravi)).expect(200);
      const anil = alerts.body.filter((a: { studentId: string }) => a.studentId === ids.Anil);
      expect(anil.map((a: { channel: string }) => a.channel).sort()).toEqual(['APP', 'SMS']);
      const sms = anil.find((a: { channel: string }) => a.channel === 'SMS');
      expect(sms).toMatchObject({ status: 'LOGGED', recipient: '98******10' });
      await api().get('/api/v1/attendance/alerts').set(as(other)).expect(200).expect([]);
      const sitaAlerts = await api().get('/api/v1/attendance/alerts').set(as(sita)).expect(200);
      expect(sitaAlerts.body.some((a: { studentId: string }) => a.studentId === ids.Anil)).toBe(
        false,
      );
    });
  });

  // --- Reports -------------------------------------------------------------------------------

  describe('reports and exports', () => {
    const kinds = [
      `daily?branchId=${'KKP'}`,
      'monthly-register?classId=KKP_A',
      'student-percentage?classId=KKP_A',
      'class-summary?branchId=KKP',
      'staff?branchId=KKP',
      'defaulters?branchId=KKP',
    ];
    const url = (k: string) =>
      `/api/v1/attendance/reports/${k.replace(/=(\w+)/, (_, key: string) => `=${ids[key]}`)}`;

    it('every report answers a table', async () => {
      for (const k of kinds) {
        const res = await api().get(url(k)).set(as(ravi)).expect(200);
        expect(res.body.columns.length).toBeGreaterThan(2);
        expect(Array.isArray(res.body.rows)).toBe(true);
      }
      const defaulters = await api().get(url('defaulters?branchId=KKP')).set(as(ravi)).expect(200);
      expect(defaulters.body.rows.map((r: { name: string }) => r.name)).toContain('Anil');
      const register = await api()
        .get(url('monthly-register?classId=KKP_A'))
        .set(as(ravi))
        .expect(200);
      expect(register.body.rows.length).toBe(4);
    });

    it('downloads as CSV, Excel and PDF need the export permission', async () => {
      const csv = await api()
        .get(`${url('student-percentage?classId=KKP_A')}&format=csv`)
        .set(as(ravi))
        .expect(200);
      expect(csv.headers['content-type']).toMatch(/text\/csv/);
      expect(csv.text).toMatch(/Student,Admission no,Section/);
      const xlsx = await api()
        .get(`${url('class-summary?branchId=KKP')}&format=xlsx`)
        .set(as(ravi))
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect((xlsx.body as Buffer).subarray(0, 2).toString()).toBe('PK');
      const pdf = await api()
        .get(`${url('daily?branchId=KKP')}&format=pdf`)
        .set(as(ravi))
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
      await api()
        .get(`${url('daily?branchId=KKP')}&format=csv`)
        .set(as(jaya))
        .expect(403);
    });

    it("reports of another branch or organization can't be opened", async () => {
      await api().get(url('daily?branchId=KKP')).set(as(sita)).expect(403);
      await api().get(url('daily?branchId=KKP')).set(as(other)).expect(404);
      await api().get('/api/v1/attendance/reports/nonsense?branchId=x').set(as(ravi)).expect(400);
    });
  });

  // --- Dashboards ----------------------------------------------------------------------------

  describe('dashboards', () => {
    it('the organization admin and director see every branch', async () => {
      for (const token of [admin, devi]) {
        const res = await api().get('/api/v1/attendance/dashboard').set(as(token)).expect(200);
        expect(res.body.enabled).toBe(true);
        expect(res.body.students.branches.map((b: { name: string }) => b.name).sort()).toEqual([
          'AMP',
          'KKP',
        ]);
        expect(res.body.staff).not.toBeNull();
        expect(typeof res.body.defaulters).toBe('number');
      }
    });

    it('a branch admin sees their branch; faculty see their branch and their own check-in', async () => {
      const r = await api().get('/api/v1/attendance/dashboard').set(as(ravi)).expect(200);
      expect(r.body.students.branches.map((b: { name: string }) => b.name)).toEqual(['KKP']);
      expect(r.body.devices).toMatchObject({ total: 1 });
      expect(r.body.pendingLeave).toBe(1); // Chitra's parent's request from the portal
      const j = await api().get('/api/v1/attendance/dashboard').set(as(jaya)).expect(200);
      expect(j.body.students.branches.map((b: { name: string }) => b.name)).toEqual(['KKP']);
      expect(j.body.staff).toBeNull();
      expect(j.body.devices).toBeNull();
      expect(j.body.me.checkIn).toBeTruthy();
    });

    it('another organization sees only its own numbers', async () => {
      const res = await api().get('/api/v1/attendance/dashboard').set(as(other)).expect(200);
      expect(res.body.students.branches).toHaveLength(1);
      expect(res.body.students.total.counts.PRESENT).toBe(0);
    });

    it("the super admin's overview has counts for every organization, and no names", async () => {
      const res = await api()
        .get('/api/v1/super-admin/attendance/overview')
        .set(as(superAdmin))
        .expect(200);
      const am = res.body.organizations.find((o: { id: string }) => o.id === orgId);
      expect(am).toMatchObject({ enabled: true, devices: 2 });
      expect(am.studentsMarked).toBeGreaterThan(0);
      expect(JSON.stringify(res.body)).not.toMatch(/Anil|Bhavya|ravi@/);
      await api().get('/api/v1/super-admin/attendance/overview').set(as(admin)).expect(403);
    });
  });

  // --- Switching the module off ----------------------------------------------------------------

  describe('switching the module off', () => {
    it('the module can be switched off without breaking anything else', async () => {
      await api()
        .put(`/api/v1/super-admin/organizations/${otherOrgId}/modules/attendance`)
        .set(as(superAdmin))
        .send({ enabled: false })
        .expect(200);
      const dash = await api().get('/api/v1/attendance/dashboard').set(as(other)).expect(200);
      expect(dash.body).toEqual({ enabled: false });
      await api().get('/api/v1/attendance/settings').set(as(other)).expect(403);
      await api().get('/api/v1/attendance/devices').set(as(other)).expect(403);
      // Students and the organization dashboard still work.
      await api().get('/api/v1/students').set(as(other)).expect(200);
      await api().get('/api/v1/dashboard').set(as(other)).expect(200);
    });

    it('a student with attendance on record still cannot be deleted', async () => {
      const res = await api().delete(`/api/v1/students/${ids.Anil}`).set(as(admin)).expect(400);
      expect(res.body.message).toMatch(/attendance on record/);
    });
  });
});
