/**
 * BIOMETRIC DEVICES (ADR-0039): registering a device to a branch, its secret key, mapping the
 * user numbers on the devices to students and staff, and the punches received.
 *
 *   attendance.device.view / create / update / delete      at the device's branch
 *
 * The key ("<device id>.<secret>") is shown ONCE when the device is added or given a new key;
 * only a hash of the secret is kept. A key only ever posts punches for its own device, branch
 * and organization (PunchesService).
 * Mapping a device user processes the punches that were waiting for it ("unmapped").
 */
import { AcademicClient } from '@app/common/clients/academic.client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, can, reachOf } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '@app/common/audit/audit.service';
import { assertBranchInUse, findBranch } from '@app/common/academic/places';
import { StudentLookupService } from '../students/student-lookup.service';
import { IdentityClient } from '@app/common/clients/identity.client';
import { CreateDeviceDto, DeviceUserDto, PunchesQuery, UpdateDeviceDto } from './dto/devices.dto';
import { hashSecret, newSecret } from './device-keys';
import { PunchesService } from './punches.service';

/** A device without its key hash (never sent out). */
function withoutKey<T extends { keyHash: string }>(device: T): Omit<T, 'keyHash'> {
  const copy: Partial<T> = { ...device };
  delete copy.keyHash;
  return copy as Omit<T, 'keyHash'>;
}

/** A device counts as online when it was heard from in the last 30 minutes. */
export const ONLINE_MINUTES = 30;

@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly students: StudentLookupService,
    private readonly staff: IdentityClient,
    private readonly punches: PunchesService,
    private readonly academic: AcademicClient,
  ) {}

  list(organizationId: string, branchId: string | undefined, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const reach = reachOf(actor, 'attendance.device.view');
      const devices = await db.attendanceDevice.findMany({
        where: {
          organizationId,
          ...(reach.everywhere ? {} : { branchId: { in: reach.branchIds } }),
          ...(branchId ? { branchId } : {}),
        },
        orderBy: { name: 'asc' },
      });
      const since = new Date(Date.now() - ONLINE_MINUTES * 60_000);
      return devices.map((d) => ({
        ...withoutKey(d),
        online: !!d.lastSeenAt && d.lastSeenAt >= since,
      }));
    });
  }

  create(organizationId: string, dto: CreateDeviceDto, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      await findBranch(this.academic, organizationId, dto.branchId);
      assertCan(actor, 'attendance.device.create', { branchId: dto.branchId });
      await assertBranchInUse(this.academic, organizationId, dto.branchId);
      // A serial number used anywhere else is refused by the unique index ("already taken").
      const secret = newSecret();
      const device = await db.attendanceDevice.create({
        data: {
          organizationId,
          branchId: dto.branchId,
          name: dto.name,
          serialNo: dto.serialNo,
          kind: dto.kind,
          protocol: dto.protocol ?? 'JSON',
          keyHash: hashSecret(secret),
        },
      });
      await this.audit.log(db, actor, {
        action: 'create',
        entity: 'attendance_device',
        entityId: device.id,
        branchId: dto.branchId,
        details: { name: dto.name, serialNo: dto.serialNo, kind: dto.kind },
      });
      return { ...withoutKey(device), deviceKey: `${device.id}.${secret}` };
    });
  }

  update(organizationId: string, id: string, dto: UpdateDeviceDto, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const device = await this.find(db, organizationId, id, actor, 'attendance.device.update');
      const after = await db.attendanceDevice.update({ where: { id }, data: dto });
      await this.audit.log(db, actor, {
        action: 'update',
        entity: 'attendance_device',
        entityId: id,
        branchId: device.branchId,
        details: { ...dto },
      });
      return withoutKey(after);
    });
  }

  /** A new key; the old one stops working at once (e.g. a lost or replaced device). */
  newKey(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const device = await this.find(db, organizationId, id, actor, 'attendance.device.update');
      const secret = newSecret();
      await db.attendanceDevice.update({ where: { id }, data: { keyHash: hashSecret(secret) } });
      await this.audit.log(db, actor, {
        action: 'new key',
        entity: 'attendance_device',
        entityId: id,
        branchId: device.branchId,
        details: { name: device.name },
      });
      return { id, deviceKey: `${id}.${secret}` };
    });
  }

  delete(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const device = await this.find(db, organizationId, id, actor, 'attendance.device.delete');
      const punches = await db.attendancePunch.count({ where: { deviceId: id } });
      if (punches > 0) {
        throw new BadRequestException(
          'This device has sent punches; switch it off instead, so the history stays explainable',
        );
      }
      await db.attendanceDevice.delete({ where: { id } });
      await this.audit.log(db, actor, {
        action: 'delete',
        entity: 'attendance_device',
        entityId: id,
        branchId: device.branchId,
        details: { name: device.name, serialNo: device.serialNo },
      });
      return { deleted: true };
    });
  }

  // --- Device users ------------------------------------------------------------------------------

  users(organizationId: string, branchId: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      await findBranch(this.academic, organizationId, branchId);
      if (!can(actor, 'attendance.device.view', { branchId })) {
        throw new NotFoundException('Branch not found');
      }
      return db.attendanceDeviceUser.findMany({
        where: { branchId },
        orderBy: { deviceUserId: 'asc' },
      });
    });
  }

  addUser(organizationId: string, dto: DeviceUserDto, actor: CurrentUser) {
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        await findBranch(this.academic, organizationId, dto.branchId);
        assertCan(actor, 'attendance.device.update', { branchId: dto.branchId });
        let personName: string;
        if (dto.person === 'STUDENT') {
          const student = dto.studentId
            ? await this.students.find(db, organizationId, dto.studentId)
            : null;
          if (!student || student.branchId !== dto.branchId) {
            throw new BadRequestException('Choose a student of this branch');
          }
          personName = student.fullName;
        } else {
          const people = await this.staff.staffAtBranch(organizationId, dto.branchId);
          const person = people.find((p) => p.id === dto.userId);
          if (!person) throw new BadRequestException('Choose a staff member of this branch');
          personName = person.name;
        }
        const taken = await db.attendanceDeviceUser.findFirst({
          where: {
            branchId: dto.branchId,
            OR: [
              { deviceUserId: dto.deviceUserId },
              dto.person === 'STUDENT' ? { studentId: dto.studentId } : { userId: dto.userId },
            ],
          },
        });
        if (taken) {
          throw new BadRequestException(
            taken.deviceUserId === dto.deviceUserId
              ? `Device user ${dto.deviceUserId} is already ${taken.personName}`
              : `${personName} already has device user ${taken.deviceUserId}`,
          );
        }
        const mapping = await db.attendanceDeviceUser.create({
          data: {
            organizationId,
            branchId: dto.branchId,
            deviceUserId: dto.deviceUserId,
            person: dto.person,
            studentId: dto.person === 'STUDENT' ? dto.studentId! : null,
            userId: dto.person === 'STAFF' ? dto.userId! : null,
            personName,
          },
        });
        // Punches that came in before the mapping existed.
        const processed = await this.punches.processWaiting(
          db,
          organizationId,
          dto.branchId,
          dto.deviceUserId,
        );
        await this.audit.log(db, actor, {
          action: 'map device user',
          entity: 'attendance_device_user',
          entityId: mapping.id,
          branchId: dto.branchId,
          details: {
            deviceUserId: dto.deviceUserId,
            person: personName,
            punchesProcessed: processed,
          },
        });
        return { ...mapping, punchesProcessed: processed };
      },
      { timeoutMs: 30_000 },
    );
  }

  removeUser(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const mapping = await db.attendanceDeviceUser.findFirst({ where: { id, organizationId } });
      if (!mapping) throw new NotFoundException('Device user not found');
      assertCan(actor, 'attendance.device.update', { branchId: mapping.branchId });
      await db.attendanceDeviceUser.delete({ where: { id } });
      await this.audit.log(db, actor, {
        action: 'unmap device user',
        entity: 'attendance_device_user',
        entityId: id,
        branchId: mapping.branchId,
        details: { deviceUserId: mapping.deviceUserId, person: mapping.personName },
      });
      return { deleted: true };
    });
  }

  /** The latest punches of a branch (all, or only unmapped / ignored). */
  punchList(organizationId: string, query: PunchesQuery, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      await findBranch(this.academic, organizationId, query.branchId);
      if (!can(actor, 'attendance.device.view', { branchId: query.branchId })) {
        throw new NotFoundException('Branch not found');
      }
      const [punches, devices] = await Promise.all([
        db.attendancePunch.findMany({
          where: { branchId: query.branchId, ...(query.state ? { state: query.state } : {}) },
          orderBy: { punchedAt: 'desc' },
          take: 300,
        }),
        db.attendanceDevice.findMany({
          where: { branchId: query.branchId },
          select: { id: true, name: true },
        }),
      ]);
      const names = new Map(devices.map((d) => [d.id, d.name]));
      return punches.map((p) => ({ ...p, deviceName: names.get(p.deviceId) ?? null }));
    });
  }

  // --- Helpers -------------------------------------------------------------------------------------

  private async find(
    db: Db,
    organizationId: string,
    id: string,
    actor: CurrentUser,
    permission: string,
  ) {
    const device = await db.attendanceDevice.findFirst({ where: { id, organizationId } });
    if (!device || !can(actor, 'attendance.device.view', { branchId: device.branchId })) {
      throw new NotFoundException('Device not found');
    }
    assertCan(actor, permission, { branchId: device.branchId });
    return device;
  }
}
