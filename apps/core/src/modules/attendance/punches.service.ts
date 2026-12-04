/**
 * BIOMETRIC PUNCHES (ADR-0039): what devices send, and how punches become attendance.
 *
 * A device logs in with its key ("<device id>.<secret>", JSON protocol) or, for ZKTeco / eSSL
 * devices that push in the "iclock" format, with its registered serial number. Finding the
 * device is the only cross-organization lookup (like a user's login); everything after it runs
 * inside the device's own organization, at the device's own branch.
 *
 * Rules:
 *   - punches are kept exactly as sent; the same punch twice (devices resend after being offline)
 *     is stored once (unique device + user + time) and counted as a duplicate;
 *   - a punch from a device user nobody is mapped to waits as UNMAPPED until someone maps them;
 *   - offline punches arriving later count for their own day (the time the finger was read);
 *   - each person's day is worked out from ALL their punches of that day: first = in, last = out,
 *     status from the shift (statusFromPunches): Present, Late, Half day, early leave noted;
 *   - the result is merged with what is there (mergeWins): by default a person's mark wins, and
 *     approved leave is never overwritten by a device;
 *   - punches on a non-working day, a locked day, or for a student not in a section that day are
 *     kept as IGNORED with the reason.
 */
import { TenantClient } from '@app/common/clients/tenant.client';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { AttendanceDevice, AttendanceDeviceUser } from '@prisma/client';
import { timingSafeEqual } from 'crypto';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '@app/common/audit/audit.service';
import { StudentLookupService } from '../students/student-lookup.service';
import { atLocalTime, localDay, mergeWins, statusFromPunches } from './attendance-rules';
import { AttendanceSettingsService, EffectiveSettings } from './attendance-settings.service';
import { hashSecret } from './device-keys';
import { findOrganization } from '../branches/places-in-use';
import { currentRecords, saveMark, saveStaffMark } from './records';
import { addDays, daysBefore, parseDay, todayIn } from './working-days';

export interface IncomingPunch {
  deviceUserId: string;
  punchedAt: Date;
}

export interface PunchSummary {
  received: number;
  duplicates: number;
  unmapped: number;
  ignored: number;
  processed: number;
}

@Injectable()
export class PunchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly settings: AttendanceSettingsService,
    private readonly students: StudentLookupService,
    private readonly tenant: TenantClient,
  ) {}

  // --- Device login --------------------------------------------------------------------------------

  /** The device a JSON-protocol key belongs to; 401 for anything else. */
  async deviceByKey(key: string | undefined): Promise<AttendanceDevice> {
    const [id, secret] = (key ?? '').split('.');
    if (!id || !secret || !/^[0-9a-f-]{36}$/i.test(id))
      throw new UnauthorizedException('Unknown device key');
    const device = await this.prisma.forAllOrganizations((db) =>
      db.attendanceDevice.findUnique({ where: { id } }),
    );
    const given = Buffer.from(hashSecret(secret));
    const kept = Buffer.from(device?.keyHash ?? '0'.repeat(64));
    if (
      !device ||
      !timingSafeEqual(given, kept) ||
      !device.isActive ||
      device.protocol !== 'JSON'
    ) {
      throw new UnauthorizedException('Unknown device key');
    }
    return device;
  }

  /** An "iclock" device, by the serial number it sends (SN=...). */
  async deviceBySerial(serialNo: string | undefined): Promise<AttendanceDevice> {
    const device = serialNo
      ? await this.prisma.forAllOrganizations((db) =>
          db.attendanceDevice.findUnique({ where: { serialNo } }),
        )
      : null;
    if (!device || !device.isActive || device.protocol !== 'ICLOCK') {
      throw new UnauthorizedException('Unknown device');
    }
    return device;
  }

  /** The device was heard from (e.g. its "anything for me?" request). */
  seen(device: AttendanceDevice) {
    return this.prisma.forOrganization(device.organizationId, (db) =>
      db.attendanceDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } }),
    );
  }

  // --- Receiving punches ----------------------------------------------------------------------------

  /** An "iclock" device's ATTLOG upload (times in the organization's time zone). */
  async receiveIclock(device: AttendanceDevice, body: string): Promise<PunchSummary> {
    const { timeZone } = await findOrganization(this.tenant, device.organizationId);
    const punches = readIclockLines(body, timeZone);
    if (punches.length === 0) {
      await this.seen(device);
      return { received: 0, duplicates: 0, unmapped: 0, ignored: 0, processed: 0 };
    }
    return this.receive(device, punches);
  }

  receive(device: AttendanceDevice, incoming: IncomingPunch[]): Promise<PunchSummary> {
    const organizationId = device.organizationId;
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        await db.attendanceDevice.update({
          where: { id: device.id },
          data: { lastSeenAt: new Date() },
        });
        // Duplicates: in this batch, or already received.
        const unique = new Map<string, IncomingPunch>();
        for (const p of incoming) unique.set(`${p.deviceUserId}|${p.punchedAt.getTime()}`, p);
        const known = await db.attendancePunch.findMany({
          where: {
            deviceId: device.id,
            deviceUserId: { in: [...new Set(incoming.map((p) => p.deviceUserId))] },
            punchedAt: { in: [...unique.values()].map((p) => p.punchedAt) },
          },
          select: { deviceUserId: true, punchedAt: true },
        });
        for (const k of known) unique.delete(`${k.deviceUserId}|${k.punchedAt.getTime()}`);
        const fresh = [...unique.values()];

        const mappings = await db.attendanceDeviceUser.findMany({
          where: {
            branchId: device.branchId,
            deviceUserId: { in: fresh.map((p) => p.deviceUserId) },
          },
        });
        const mapped = new Map(mappings.map((m) => [m.deviceUserId, m]));
        await db.attendancePunch.createMany({
          data: fresh.map((p) => ({
            organizationId,
            branchId: device.branchId,
            deviceId: device.id,
            deviceUserId: p.deviceUserId,
            punchedAt: p.punchedAt,
            state: mapped.has(p.deviceUserId) ? ('PROCESSED' as const) : ('UNMAPPED' as const),
          })),
          skipDuplicates: true,
        });

        const settings = await this.settings.effective(db, organizationId, device.branchId);
        const days = new Map<string, { mapping: AttendanceDeviceUser; day: string }>();
        for (const p of fresh) {
          const mapping = mapped.get(p.deviceUserId);
          if (!mapping) continue;
          const day = localDay(p.punchedAt, settings.timeZone);
          days.set(`${p.deviceUserId}|${day}`, { mapping, day });
        }
        let ignored = 0;
        for (const { mapping, day } of days.values()) {
          if (!(await this.processDay(db, organizationId, mapping, day, settings))) ignored++;
        }
        const summary = {
          received: incoming.length,
          duplicates: incoming.length - fresh.length,
          unmapped: fresh.filter((p) => !mapped.has(p.deviceUserId)).length,
          ignored,
          processed: days.size - ignored,
        };
        if (fresh.length > 0) {
          await this.audit.log(
            db,
            { type: 'unknown', id: null, name: `Device: ${device.name}`, organizationId },
            {
              action: 'receive punches',
              entity: 'attendance_device',
              entityId: device.id,
              branchId: device.branchId,
              details: { ...summary },
            },
          );
        }
        return summary;
      },
      { timeoutMs: 60_000 },
    );
  }

  /**
   * Punches that waited for a mapping (UNMAPPED) become attendance. Called when a device user is
   * mapped (DevicesService.addUser, which logs). Returns how many punches were processed.
   */
  async processWaiting(db: Db, organizationId: string, branchId: string, deviceUserId: string) {
    const [waiting, mapping] = await Promise.all([
      db.attendancePunch.findMany({ where: { branchId, deviceUserId, state: 'UNMAPPED' } }),
      db.attendanceDeviceUser.findFirst({ where: { branchId, deviceUserId } }),
    ]);
    if (!waiting.length || !mapping) return 0;
    await db.attendancePunch.updateMany({
      where: { id: { in: waiting.map((p) => p.id) } },
      data: { state: 'PROCESSED' },
    });
    const settings = await this.settings.effective(db, organizationId, branchId);
    const days = new Set(waiting.map((p) => localDay(p.punchedAt, settings.timeZone)));
    for (const day of days) await this.processDay(db, organizationId, mapping, day, settings);
    return waiting.length;
  }

  /**
   * Works out one person's day from their punches at the branch and saves it (when the merge
   * rule lets the device win). false = the punches were ignored (with the reason on them).
   */
  private async processDay(
    db: Db,
    organizationId: string,
    mapping: AttendanceDeviceUser,
    day: string,
    settings: EffectiveSettings,
  ): Promise<boolean> {
    const start = atLocalTime(day, '00:00', settings.timeZone);
    const punches = await db.attendancePunch.findMany({
      where: {
        branchId: mapping.branchId,
        deviceUserId: mapping.deviceUserId,
        state: { not: 'UNMAPPED' },
        punchedAt: { gte: start, lt: addDays(start, 1) },
      },
      orderBy: { punchedAt: 'asc' },
    });
    const ignore = async (note: string) => {
      await db.attendancePunch.updateMany({
        where: { id: { in: punches.map((p) => p.id) } },
        data: { state: 'IGNORED', note },
      });
      return false;
    };
    const date = parseDay(day)!;
    const info = await this.settings.dayInfo(db, organizationId, mapping.branchId, date);
    if (!info.working) return ignore(`Not a working day: ${info.reason}`);
    if (day < daysBefore(todayIn(settings.timeZone), settings.lockDays)) {
      return ignore('The day is locked');
    }
    const device = { id: punches[0].deviceId, name: 'Biometric device' };
    const times = punches.map((p) => p.punchedAt);

    if (mapping.person === 'STUDENT') {
      const placement = await this.students.placementOn(db, mapping.studentId!, date);
      if (!placement || placement.branchId !== mapping.branchId) {
        return ignore('The student was not in a section of this branch that day');
      }
      const shift = await this.settings.shiftFor(db, mapping.branchId, {
        person: 'STUDENT',
        classId: placement.classId,
      });
      const result = statusFromPunches(times, shift, settings.timeZone)!;
      const current = (await currentRecords(db, [mapping.studentId!], date, 0)).get(
        mapping.studentId!,
      );
      if (mergeWins(current?.source ?? null, 'BIOMETRIC', settings.mergeRule)) {
        await saveMark(
          db,
          organizationId,
          device,
          {
            studentId: mapping.studentId!,
            classId: placement.classId,
            academicYearId: placement.academicYearId,
            branchId: placement.branchId,
            date,
            period: 0,
            status: result.status,
            remark: result.note,
            source: 'BIOMETRIC',
            inTime: result.inTime,
            outTime: result.outTime,
          },
          current,
          'From the biometric device',
        );
      }
    } else {
      const shift = await this.settings.shiftFor(db, mapping.branchId, {
        person: 'STAFF',
        userId: mapping.userId,
      });
      const result = statusFromPunches(times, shift, settings.timeZone)!;
      const current = await db.attendanceStaffRecord.findFirst({
        where: { userId: mapping.userId!, date, isCurrent: true },
      });
      if (mergeWins(current?.source ?? null, 'BIOMETRIC', settings.mergeRule)) {
        await saveStaffMark(
          db,
          organizationId,
          device,
          {
            userId: mapping.userId!,
            branchId: mapping.branchId,
            date,
            status: result.status,
            remark: result.note,
            source: 'BIOMETRIC',
            checkIn: result.inTime,
            checkOut: result.outTime,
          },
          'From the biometric device',
        );
      }
    }
    await db.attendancePunch.updateMany({
      where: { id: { in: punches.map((p) => p.id) } },
      data: { state: 'PROCESSED', note: null },
    });
    return true;
  }
}

/**
 * Reads the "ATTLOG" lines a ZKTeco / eSSL device pushes: "1042\t2026-12-03 09:02:11\t0\t1 ...".
 * Times are the device's wall clock, i.e. the organization's time zone.
 */
export function readIclockLines(body: string, timeZone: string): IncomingPunch[] {
  const punches: IncomingPunch[] = [];
  for (const line of body.split(/\r?\n/)) {
    const [pin, stamp] = line.split('\t');
    const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(stamp?.trim() ?? '');
    if (!pin?.trim() || !match || !/^[A-Za-z0-9_-]{1,30}$/.test(pin.trim())) continue;
    punches.push({
      deviceUserId: pin.trim(),
      punchedAt: atLocalTime(match[1], match[2], timeZone),
    });
  }
  return punches;
}
