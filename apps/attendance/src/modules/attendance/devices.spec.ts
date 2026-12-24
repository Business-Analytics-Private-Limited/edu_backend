/**
 * Unit tests of biometric devices and punches (ADR-0039) on an in-memory database: registering
 * devices and keys, mapping device users, device login, receiving punches (duplicates, unmapped,
 * ignored days, the merge rule), punches waiting for a mapping, and the device API.
 * "Today" is Thursday 2026-12-03 in India.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { AuditService } from '@app/common/audit/audit.service';
import type { IdentityClient } from '@app/common/clients/identity.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import { academicWorld, SECTION_A, YEAR } from '@app/common/testing/academic-world';
import { BRANCH, fake, fakePrisma, ORG, OTHER_BRANCH, staff } from '@app/common/testing/fakes';
import { memoryDb, schemaOf } from '@app/common/testing/memory-db';
import type { AttendanceDevice } from '@eduplatform/prisma-attendance';
import { atLocalTime } from './attendance-rules';
import { AttendanceSettingsService } from './attendance-settings.service';
import { DeviceApiController } from './device-api.controller';
import { DeviceLogsService } from './device-logs.service';
import { DevicesService } from './devices.service';
import { PunchesService } from './punches.service';
import { BiometricAdapterRegistry } from './adapters/biometric-adapter.registry';
import { JsonRestAdapter } from './adapters/json-rest.adapter';
import { SoapWebApiAdapter } from './adapters/soap-webapi.adapter';

const TODAY = '2026-12-03';
const IST = 'Asia/Kolkata';
const DEVICES = [
  'attendance.device.view',
  'attendance.device.create',
  'attendance.device.update',
  'attendance.device.delete',
];
const admin = staff(DEVICES);
const mainAdmin = staff(DEVICES, { branchId: BRANCH });
const viewer = staff(['attendance.device.view'], { branchId: BRANCH });
const northAdmin = staff(DEVICES, { branchId: OTHER_BRANCH });
const T1 = '0193c000-0000-7000-8000-0000000000b1';
const at = (time: string, day = TODAY) => atLocalTime(day, time, IST);

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(`${TODAY}T10:00:00Z`),
    doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'],
  });
});
afterAll(() => jest.useRealTimers());

function setup() {
  const world = academicWorld();
  const db = memoryDb({}, schemaOf('attendance'));
  const prisma = fakePrisma(db as never);
  const audit = fake<AuditService>();
  const students = fake<StudentsClient>();
  students.find.mockImplementation(
    async (_o, id: string) =>
      (id === 'ravi' ? { id: 'ravi', fullName: 'Ravi', branchId: BRANCH } : null) as never,
  );
  students.placementOn.mockImplementation(
    async (_o, id: string) =>
      (id === 'ravi'
        ? { classId: SECTION_A, academicYearId: YEAR, branchId: BRANCH }
        : null) as never,
  );
  const identity = fake<IdentityClient>();
  identity.staffAtBranch.mockResolvedValue([{ id: T1, name: 'Lakshmi', roleNames: [] }] as never);
  const settings = new AttendanceSettingsService(
    prisma as never,
    audit,
    world.academic,
    world.tenant,
  );
  const punches = new PunchesService(prisma as never, audit, settings, students, world.tenant);
  const soap = new SoapWebApiAdapter();
  const jsonRest = new JsonRestAdapter();
  const adapters = new BiometricAdapterRegistry(soap, jsonRest);
  const devices = new DevicesService(
    prisma as never,
    audit,
    students,
    identity,
    punches,
    world.academic,
    adapters,
  );
  return {
    world,
    db,
    prisma,
    audit,
    students,
    identity,
    settings,
    punches,
    devices,
    soap,
    jsonRest,
  };
}

const gate = { branchId: BRANCH, name: 'Gate', serialNo: 'SN-1', kind: 'FINGERPRINT' };

async function withDevice(extra: object = {}) {
  const env = setup();
  const device = await env.devices.create(ORG, { ...gate, ...extra } as never, admin);
  // The stored device, as the device login gives it.
  const row = () =>
    env.db.rows.attendanceDevice.find((d) => d.id === device.id)! as never as AttendanceDevice;
  return { ...env, device, row };
}

const currentDay = (env: ReturnType<typeof setup>, studentId = 'ravi') =>
  (env.db.rows.attendanceRecord ?? []).find(
    (r) => r.isCurrent && r.studentId === studentId && r.period === 0,
  );

describe('DevicesService', () => {
  it('registers a device with a key shown once, lists, changes and deletes it', async () => {
    const { devices, device, db, audit } = await withDevice();
    expect(device.deviceKey).toMatch(new RegExp(`^${device.id}\\.`));
    expect(device).not.toHaveProperty('keyHash');
    expect(device).toMatchObject({ protocol: 'JSON', name: 'Gate' });
    expect(audit.log).toHaveBeenCalledWith(
      expect.anything(),
      admin,
      expect.objectContaining({ action: 'create', entity: 'attendance_device' }),
    );
    const list = await devices.list(ORG, undefined, viewer);
    expect(list).toEqual([expect.objectContaining({ id: device.id, online: false })]);
    db.rows.attendanceDevice[0].lastSeenAt = new Date();
    expect((await devices.list(ORG, BRANCH, admin))[0].online).toBe(true);
    expect(await devices.list(ORG, undefined, northAdmin)).toEqual([]);
    expect(
      await devices.update(ORG, device.id, { name: 'Main gate' } as never, mainAdmin),
    ).toMatchObject({ name: 'Main gate' });
    const key = await devices.newKey(ORG, device.id, mainAdmin);
    expect(key.deviceKey).not.toBe(device.deviceKey);
    db.rows.attendancePunch = [{ deviceId: device.id }];
    await expect(devices.delete(ORG, device.id, mainAdmin)).rejects.toThrow(
      'switch it off instead',
    );
    db.rows.attendancePunch = [];
    expect(await devices.delete(ORG, device.id, mainAdmin)).toEqual({ deleted: true });
  });

  it('keeps devices of other branches out of reach', async () => {
    const { devices, device } = await withDevice();
    await expect(devices.update(ORG, device.id, {} as never, northAdmin)).rejects.toThrow(
      NotFoundException,
    );
    await expect(devices.delete(ORG, device.id, viewer)).rejects.toThrow(ForbiddenException);
    await expect(devices.newKey(ORG, 'missing', admin)).rejects.toThrow('Device not found');
    await expect(devices.create(ORG, gate as never, northAdmin)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('maps device users to students and staff, once each', async () => {
    const { devices, audit } = await withDevice();
    const ravi = await devices.addUser(
      ORG,
      { branchId: BRANCH, deviceUserId: '1042', person: 'STUDENT', studentId: 'ravi' } as never,
      mainAdmin,
    );
    expect(ravi).toMatchObject({
      personName: 'Ravi',
      studentId: 'ravi',
      userId: null,
      punchesProcessed: 0,
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.anything(),
      mainAdmin,
      expect.objectContaining({ action: 'map device user' }),
    );
    await expect(
      devices.addUser(
        ORG,
        { branchId: BRANCH, deviceUserId: '1042', person: 'STAFF', userId: T1 } as never,
        mainAdmin,
      ),
    ).rejects.toThrow('Device user 1042 is already Ravi');
    await expect(
      devices.addUser(
        ORG,
        { branchId: BRANCH, deviceUserId: '7', person: 'STUDENT', studentId: 'ravi' } as never,
        mainAdmin,
      ),
    ).rejects.toThrow('Ravi already has device user 1042');
    await expect(
      devices.addUser(
        ORG,
        { branchId: BRANCH, deviceUserId: '8', person: 'STUDENT', studentId: 'nobody' } as never,
        mainAdmin,
      ),
    ).rejects.toThrow('Choose a student of this branch');
    await expect(
      devices.addUser(
        ORG,
        { branchId: BRANCH, deviceUserId: '8', person: 'STUDENT' } as never,
        mainAdmin,
      ),
    ).rejects.toThrow('Choose a student of this branch');
    await expect(
      devices.addUser(
        ORG,
        { branchId: BRANCH, deviceUserId: '8', person: 'STAFF', userId: 'x' } as never,
        mainAdmin,
      ),
    ).rejects.toThrow('Choose a staff member of this branch');
    expect(
      await devices.addUser(
        ORG,
        { branchId: BRANCH, deviceUserId: '9', person: 'STAFF', userId: T1 } as never,
        mainAdmin,
      ),
    ).toMatchObject({ personName: 'Lakshmi', studentId: null });
    expect((await devices.users(ORG, BRANCH, viewer)).map((u) => u.deviceUserId)).toEqual([
      '1042',
      '9',
    ]);
    await expect(devices.users(ORG, BRANCH, northAdmin)).rejects.toThrow(NotFoundException);
    expect(await devices.removeUser(ORG, ravi.id, mainAdmin)).toEqual({ deleted: true });
    await expect(devices.removeUser(ORG, ravi.id, mainAdmin)).rejects.toThrow(
      'Device user not found',
    );
  });

  it('lists punches with device names', async () => {
    const { devices, punches, row, device } = await withDevice();
    await punches.receive(row(), [{ deviceUserId: '5', punchedAt: at('09:00') }]);
    const list = await devices.punchList(ORG, { branchId: BRANCH } as never, viewer);
    expect(list).toEqual([
      expect.objectContaining({
        deviceUserId: '5',
        state: 'UNMAPPED',
        deviceName: 'Gate',
        deviceId: device.id,
      }),
    ]);
    expect(
      await devices.punchList(ORG, { branchId: BRANCH, state: 'IGNORED' } as never, viewer),
    ).toEqual([]);
    await expect(devices.punchList(ORG, { branchId: BRANCH } as never, northAdmin)).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('device login', () => {
  it('finds a JSON device by its key, refusing anything else', async () => {
    const { punches, device, row } = await withDevice();
    expect((await punches.deviceByKey(device.deviceKey)).id).toBe(device.id);
    await expect(punches.deviceByKey(undefined)).rejects.toThrow(UnauthorizedException);
    await expect(punches.deviceByKey('not-a-key')).rejects.toThrow(UnauthorizedException);
    await expect(punches.deviceByKey(`${device.id}.wrong`)).rejects.toThrow(UnauthorizedException);
    await expect(punches.deviceByKey('00000000-0000-7000-8000-00000000ffff.x')).rejects.toThrow(
      UnauthorizedException,
    );
    row().isActive = false;
    await expect(punches.deviceByKey(device.deviceKey)).rejects.toThrow(UnauthorizedException);
  });

  it('finds an iclock device by its serial number', async () => {
    const { punches, row } = await withDevice({ protocol: 'ICLOCK' });
    expect((await punches.deviceBySerial('SN-1')).name).toBe('Gate');
    await expect(punches.deviceBySerial(undefined)).rejects.toThrow('Unknown device');
    await expect(punches.deviceBySerial('SN-9')).rejects.toThrow('Unknown device');
    row().protocol = 'JSON';
    await expect(punches.deviceBySerial('SN-1')).rejects.toThrow('Unknown device');
  });
});

describe('receiving punches', () => {
  async function mapped(extra: object = {}) {
    const env = await withDevice(extra);
    await env.devices.addUser(
      ORG,
      { branchId: BRANCH, deviceUserId: '1042', person: 'STUDENT', studentId: 'ravi' } as never,
      admin,
    );
    await env.devices.addUser(
      ORG,
      { branchId: BRANCH, deviceUserId: '9', person: 'STAFF', userId: T1 } as never,
      admin,
    );
    return env;
  }

  it('stores punches once, waits on unmapped ones, and works out the day', async () => {
    const env = await mapped();
    const sent = [
      { deviceUserId: '1042', punchedAt: at('08:55') },
      { deviceUserId: '1042', punchedAt: at('08:55') },
      { deviceUserId: '1042', punchedAt: at('15:30') },
      { deviceUserId: '77', punchedAt: at('09:00') },
    ];
    expect(await env.punches.receive(env.row(), sent)).toEqual({
      received: 4,
      duplicates: 1,
      unmapped: 1,
      ignored: 0,
      processed: 1,
    });
    expect(currentDay(env)).toMatchObject({
      status: 'PRESENT',
      source: 'BIOMETRIC',
      inTime: at('08:55'),
      outTime: at('15:30'),
      markedByName: 'Biometric device',
    });
    expect(env.row().lastSeenAt).toEqual(new Date());
    expect(env.audit.log).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ name: 'Device: Gate' }),
      expect.objectContaining({ action: 'receive punches' }),
    );
    // Sent again after being offline: all duplicates, no audit entry.
    env.audit.log.mockClear();
    expect(await env.punches.receive(env.row(), sent.slice(0, 1))).toMatchObject({
      duplicates: 1,
      processed: 0,
    });
    expect(env.audit.log).not.toHaveBeenCalled();
  });

  it("puts a staff member's punches on the staff register", async () => {
    const env = await mapped();
    await env.punches.receive(env.row(), [{ deviceUserId: '9', punchedAt: at('09:10') }]);
    expect(env.db.rows.attendanceStaffRecord.find((r) => r.isCurrent)).toMatchObject({
      userId: T1,
      status: 'PRESENT',
      source: 'BIOMETRIC',
      checkIn: at('09:10'),
    });
  });

  it('lets a manual mark win by default, and the device win when chosen', async () => {
    const env = await mapped();
    env.db.rows.attendanceRecord = [
      {
        id: 'm',
        organizationId: ORG,
        studentId: 'ravi',
        classId: SECTION_A,
        academicYearId: YEAR,
        branchId: BRANCH,
        date: new Date(`${TODAY}T00:00:00Z`),
        period: 0,
        status: 'ABSENT',
        source: 'MANUAL',
        isCurrent: true,
        remark: null,
        inTime: null,
        outTime: null,
      },
    ];
    await env.punches.receive(env.row(), [{ deviceUserId: '1042', punchedAt: at('09:00') }]);
    expect(currentDay(env)!.status).toBe('ABSENT');
    await env.settings.update(
      ORG,
      { mergeRule: 'BIOMETRIC_WINS' } as never,
      staff(['attendance.policy.update']),
    );
    await env.punches.receive(env.row(), [{ deviceUserId: '1042', punchedAt: at('09:05') }]);
    expect(currentDay(env)).toMatchObject({
      status: 'PRESENT',
      correctionReason: 'From the biometric device',
    });
  });

  it('ignores punches on non-working, locked days and for students not placed there', async () => {
    const env = await mapped();
    const r1 = await env.punches.receive(env.row(), [
      { deviceUserId: '1042', punchedAt: at('09:00', '2026-11-29') },
    ]);
    expect(r1).toMatchObject({ ignored: 1, processed: 0 });
    expect(env.db.rows.attendancePunch[0]).toMatchObject({
      state: 'IGNORED',
      note: 'Not a working day: Sunday (weekly off)',
    });
    await env.punches.receive(env.row(), [
      { deviceUserId: '1042', punchedAt: at('09:00', '2026-11-02') },
    ]);
    expect(env.db.rows.attendancePunch[1]).toMatchObject({
      state: 'IGNORED',
      note: 'The day is locked',
    });
    env.students.placementOn.mockResolvedValue(null as never);
    await env.punches.receive(env.row(), [{ deviceUserId: '1042', punchedAt: at('09:00') }]);
    expect(env.db.rows.attendancePunch[2].note).toBe(
      'The student was not in a section of this branch that day',
    );
  });

  it('processes waiting punches when their device user is mapped', async () => {
    const env = await withDevice();
    await env.punches.receive(env.row(), [
      { deviceUserId: '1042', punchedAt: at('08:50') },
      { deviceUserId: '1042', punchedAt: at('16:00') },
    ]);
    expect(currentDay(env)).toBeUndefined();
    const m = await env.devices.addUser(
      ORG,
      { branchId: BRANCH, deviceUserId: '1042', person: 'STUDENT', studentId: 'ravi' } as never,
      admin,
    );
    expect(m.punchesProcessed).toBe(2);
    expect(currentDay(env)).toMatchObject({ status: 'PRESENT', source: 'BIOMETRIC' });
    expect(env.db.rows.attendancePunch.every((p) => p.state === 'PROCESSED')).toBe(true);
  });

  it('reads iclock uploads in the organization’s time zone', async () => {
    const env = await mapped({ protocol: 'ICLOCK' });
    const body = `1042\t${TODAY} 08:58:00\t0\t1\nbad line\n\t${TODAY} 09:00:00\n`;
    expect(await env.punches.receiveIclock(env.row(), body)).toMatchObject({
      received: 1,
      processed: 1,
    });
    expect(currentDay(env)!.inTime).toEqual(at('08:58'));
    env.row().lastSeenAt = null;
    expect(await env.punches.receiveIclock(env.row(), '')).toEqual({
      received: 0,
      duplicates: 0,
      unmapped: 0,
      ignored: 0,
      processed: 0,
    });
    expect(env.row().lastSeenAt).toEqual(new Date());
  });
});

describe('DeviceApiController', () => {
  it('takes JSON punches with the key', async () => {
    const { punches, device } = await withDevice();
    const c = new DeviceApiController(punches);
    expect(
      await c.receive(device.deviceKey, {
        punches: [{ deviceUserId: '5', punchedAt: `${TODAY}T03:30:00Z` }],
      } as never),
    ).toMatchObject({ received: 1, unmapped: 1 });
    await expect(c.receive('nope', { punches: [] } as never)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('speaks the iclock protocol', async () => {
    const { punches, row } = await withDevice({ protocol: 'ICLOCK' });
    const c = new DeviceApiController(punches);
    expect(await c.iclockHello('SN-1')).toContain('GET OPTION FROM: SN-1');
    expect(await c.iclockUpload('SN-1', 'OPERLOG', 'x')).toBe('OK');
    expect(await c.iclockUpload('SN-1', 'ATTLOG', `5\t${TODAY} 09:00:00`)).toBe('OK: 1');
    expect(await c.iclockUpload('SN-1', 'ATTLOG', { not: 'text' })).toBe('OK: 0');
    expect(await c.iclockCommands('SN-1')).toBe('OK');
    expect(await c.iclockCommandResult('SN-1')).toBe('OK');
    await expect(c.iclockCommandResult('SN-2')).rejects.toThrow(UnauthorizedException);
    expect(row().lastSeenAt).toEqual(new Date());
  });
});

describe('Biometric Pull Adapters & Auto-Mapping', () => {
  it('parses SOAP GetTransactionsLog XML responses and detects DB-down HTTP 200 errors', () => {
    const soap = new SoapWebApiAdapter();
    const okXml = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <GetTransactionsLogResponse xmlns="http://tempuri.org/">
      <GetTransactionsLogResult>Logs Count:2</GetTransactionsLogResult>
      <strDataList>ADM101\t2026-12-10 08:55:00\r\nADM102\t2026-12-10 09:05:10</strDataList>
    </GetTransactionsLogResponse>
  </soap:Body>
</soap:Envelope>`;
    const parsed = soap.parseSoapResponse(200, okXml, 42);
    expect(parsed.ok).toBe(true);
    expect(parsed.message).toBe('Logs Count:2');
    expect(parsed.punches).toHaveLength(2);
    expect(parsed.punches[0].deviceUserId).toBe('ADM101');

    const errXml = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <GetTransactionsLogResponse xmlns="http://tempuri.org/">
      <GetTransactionsLogResult>SQL Server connection failed</GetTransactionsLogResult>
      <strDataList></strDataList>
    </GetTransactionsLogResponse>
  </soap:Body>
</soap:Envelope>`;
    const failed = soap.parseSoapResponse(200, errXml, 10);
    expect(failed.ok).toBe(false);
    expect(failed.message).toBe('SQL Server connection failed');
    expect(failed.punches).toHaveLength(0);
  });

  it('parses JSON/REST responses with standard and custom field mappings', () => {
    const jsonRest = new JsonRestAdapter();
    const res1 = jsonRest.parseJsonResponse(200, {
      logs: [
        { admNo: 'SMP26001', punchTime: '2026-12-10 08:50:00' },
        { admNo: 'SMP26002', punchTime: '2026-12-10T09:10:00+05:30' },
      ],
    });
    expect(res1.ok).toBe(true);
    expect(res1.punches).toHaveLength(2);
    expect(res1.punches[0].deviceUserId).toBe('SMP26001');

    const res2 = jsonRest.parseJsonResponse(
      200,
      { records: [{ emp: 'E99', ts: '2026-12-10 09:00:00' }] },
      12,
      { dataPath: 'records', userIdField: 'emp', timestampField: 'ts' },
    );
    expect(res2.ok).toBe(true);
    expect(res2.punches[0].deviceUserId).toBe('E99');
  });

  it("refuses a Pull URL inside the server's own network", async () => {
    const env = await withDevice();
    const inside = { syncMode: 'PULL', protocol: 'JSON_REST', pullUrl: 'http://10.0.0.5/logs' };
    await expect(
      env.devices.create(ORG, { ...gate, serialNo: 'SN-2', ...inside } as never, admin),
    ).rejects.toThrow('public address');
    await expect(
      env.devices.update(ORG, env.device.id, { pullUrl: inside.pullUrl } as never, admin),
    ).rejects.toThrow('public address');
    expect(env.db.rows.attendanceDevice).toHaveLength(1);
  });

  it('auto-maps deviceUserId by Student.admissionNo when autoMapByAdmissionNo is enabled', async () => {
    const env = setup();
    env.students.byAdmissionNos.mockResolvedValue([
      {
        id: 'ravi',
        fullName: 'Ravi Kumar',
        admissionNo: 'A101',
        branchId: BRANCH,
        status: 'ACTIVE',
      },
    ] as never);
    const created = await env.devices.create(
      ORG,
      {
        ...gate,
        syncMode: 'PULL',
        protocol: 'SOAP_XML',
        pullUrl: 'http://13.204.136.10:81/iclock/WEBAPIService.asmx',
        autoMapByAdmissionNo: true,
      } as never,
      staff(['attendance.device.create']),
    );
    const row = env.db.rows.attendanceDevice.find((d) => d.id === created.id)!;
    const summary = await env.punches.receive(row as never, [
      { deviceUserId: 'A101', punchedAt: new Date(`${TODAY}T03:30:00Z`) },
    ]);
    expect(summary).toMatchObject({ received: 1, duplicates: 0, unmapped: 0 });
    expect(env.db.rows.attendanceDeviceUser).toHaveLength(1);
    expect(env.db.rows.attendanceDeviceUser[0]).toMatchObject({
      deviceUserId: 'A101',
      studentId: 'ravi',
    });
  });

  it('automatically polls active PULL devices via runAutoPullEverywhere without manual Sync now', async () => {
    const env = setup();
    env.students.byAdmissionNos.mockResolvedValue([
      {
        id: 'ravi',
        fullName: 'Ravi Kumar',
        admissionNo: 'A101',
        branchId: BRANCH,
        status: 'ACTIVE',
      },
    ] as never);
    const created = await env.devices.create(
      ORG,
      {
        ...gate,
        syncMode: 'PULL',
        protocol: 'SOAP_XML',
        pullUrl: 'http://13.204.136.10:81/iclock/WEBAPIService.asmx',
        autoMapByAdmissionNo: true,
      } as never,
      staff(['attendance.device.create']),
    );
    const pullSpy = jest.fn().mockResolvedValue({
      ok: true,
      httpStatus: 200,
      durationMs: 25,
      message: 'Logs Count:1',
      punches: [{ deviceUserId: 'A101', punchedAt: new Date(`${TODAY}T03:30:00Z`) }],
    });
    const registryMock = { get: () => ({ protocol: 'SOAP_XML', pullLogs: pullSpy }) };
    const tenantMock = { organizationIds: jest.fn().mockResolvedValue([ORG]) };
    const autoDevices = new (
      env.devices.constructor as new (...args: unknown[]) => typeof env.devices
    )(
      env.prisma,
      env.audit,
      env.students,
      env.identity,
      env.punches,
      env.world.academic,
      registryMock,
      undefined,
      tenantMock,
    );

    await autoDevices.runAutoPullEverywhere();

    expect(tenantMock.organizationIds).toHaveBeenCalledWith({ module: 'attendance' });
    expect(pullSpy).toHaveBeenCalledTimes(1);
    expect(env.db.rows.attendanceDevicePoll).toHaveLength(1);
    expect(env.db.rows.attendanceDevicePoll[0]).toMatchObject({
      deviceId: created.id,
      ok: true,
      punchCount: 1,
    });
  });

  it('archives past-day raw punches to server files and keeps only recent punches in DB', async () => {
    const { db, punches, device } = await withDevice();
    const yesterday = new Date(Date.now() - 2 * 86_400_000);
    const today = new Date();
    (db.rows.attendancePunch ??= []).push(
      {
        id: 'old-1',
        organizationId: ORG,
        branchId: BRANCH,
        deviceId: device.id,
        deviceUserId: 'A101',
        punchedAt: yesterday,
        state: 'PROCESSED',
        note: null,
        receivedAt: yesterday,
      } as never,
      {
        id: 'new-1',
        organizationId: ORG,
        branchId: BRANCH,
        deviceId: device.id,
        deviceUserId: 'A101',
        punchedAt: today,
        state: 'PROCESSED',
        note: null,
        receivedAt: today,
      } as never,
    );
    const tmpArchive = mkdtempSync(join(tmpdir(), 'punch-archive-'));
    try {
      const cutoff = new Date(Date.now() - 86_400_000);
      const res = await punches.archivePastPunchesForOrg(ORG, cutoff, tmpArchive);
      expect(res.archived).toBe(1);
      expect(db.rows.attendancePunch.map((p) => p.id)).toEqual(['new-1']);
      const files = readdirSync(join(tmpArchive, ORG));
      expect(files.length).toBe(1);
      expect(existsSync(join(tmpArchive, ORG, files[0]))).toBe(true);
      const content = readFileSync(join(tmpArchive, ORG, files[0]), 'utf8');
      expect(content).toContain('"id":"old-1"');
    } finally {
      rmSync(tmpArchive, { recursive: true, force: true });
    }
  });

  describe('the archive leaves what attendance still needs', () => {
    const YESTERDAY = '2026-12-02';
    let folder: string;
    beforeEach(() => {
      folder = mkdtempSync(join(tmpdir(), 'punch-archive-'));
      process.env.PUNCH_ARCHIVE_DIR = folder;
    });
    afterEach(() => {
      delete process.env.PUNCH_ARCHIVE_DIR;
      delete process.env.PUNCH_RETENTION_DAYS;
      rmSync(folder, { recursive: true, force: true });
    });
    const ravi7 = { branchId: BRANCH, deviceUserId: '7', person: 'STUDENT', studentId: 'ravi' };
    const punch = (day: string, time: string, deviceUserId = '7') => ({
      deviceUserId,
      punchedAt: at(time, day),
    });
    /** The in-memory database doesn't fill the default time of receiving. */
    const received = (env: ReturnType<typeof setup>) =>
      env.db.rows.attendancePunch.forEach((p) => (p.receivedAt ??= new Date()));

    it('keeps the arrival time when a punch of yesterday arrives late', async () => {
      const env = await withDevice();
      await env.devices.addUser(ORG, ravi7 as never, admin);
      await env.punches.receive(env.row(), [punch(YESTERDAY, '09:00')]);
      received(env);
      // Even when the server is set to keep less than the lock period.
      process.env.PUNCH_RETENTION_DAYS = '1';
      expect(await env.punches.archivePastPunchesForOrg(ORG)).toEqual({ archived: 0 });
      await env.punches.receive(env.row(), [punch(YESTERDAY, '16:30')]);
      expect(currentDay(env)).toMatchObject({
        inTime: at('09:00', YESTERDAY),
        outTime: at('16:30', YESTERDAY),
      });
    });

    it('keeps unmapped punches, archives the rest after 30 days, and lists both', async () => {
      const env = await withDevice();
      await env.devices.addUser(ORG, ravi7 as never, admin);
      const old = '2026-11-02';
      await env.punches.receive(env.row(), [punch(old, '09:00'), punch(old, '09:10', '99')]);
      await env.punches.receive(env.row(), [punch('2026-11-03', '09:00')]);
      received(env);
      expect(await env.punches.archivePastPunchesForOrg(ORG)).toEqual({ archived: 1 });
      expect(env.db.rows.attendancePunch).toEqual([
        expect.objectContaining({ deviceUserId: '99', state: 'UNMAPPED' }),
        expect.objectContaining({ punchedAt: at('09:00', '2026-11-03') }),
      ]);

      const withLogs = new DevicesService(
        env.prisma as never,
        env.audit,
        env.students,
        env.identity,
        env.punches,
        env.world.academic,
        new BiometricAdapterRegistry(env.soap, env.jsonRest),
        undefined,
        env.world.tenant,
        new DeviceLogsService(),
        env.settings,
      );
      const list = await withLogs.punchList(ORG, { branchId: BRANCH, date: old } as never, admin);
      expect(list.map((p) => p.deviceUserId)).toEqual(['99', '7']);
      expect(await withLogs.archivedPunchDays(ORG, BRANCH, admin)).toMatchObject({
        days: [old],
        minDate: old,
      });
    });
  });

  it('caches punches and bumps branch version only when updates arrive', async () => {
    const logs = new DeviceLogsService();
    expect(logs.getStatus(BRANCH).version).toBe(0);

    let dbHits = 0;
    const load = async () => {
      dbHits++;
      return [{ id: 'p1' }];
    };
    expect(await logs.getCachedPunches(BRANCH, '', load)).toEqual([{ id: 'p1' }]);
    expect(await logs.getCachedPunches(BRANCH, '', load)).toEqual([{ id: 'p1' }]);
    expect(dbHits).toBe(1);

    // Same poll outcome does not bump version again after initial record
    expect(
      logs.recordPoll('dev-1', BRANCH, {
        ok: true,
        message: 'OK',
        punchCount: 0,
        polledAt: new Date(),
      }),
    ).toBe(true);
    const v1 = logs.getStatus(BRANCH).version;
    expect(
      logs.recordPoll('dev-1', BRANCH, {
        ok: true,
        message: 'OK',
        punchCount: 0,
        polledAt: new Date(),
      }),
    ).toBe(false);
    expect(logs.getStatus(BRANCH).version).toBe(v1);

    // New punch invalidates cache and bumps version
    logs.markUpdated(BRANCH);
    expect(logs.getStatus(BRANCH).version).toBe(v1 + 1);
    await logs.getCachedPunches(BRANCH, '', load);
    expect(dbHits).toBe(2);
  });
});
