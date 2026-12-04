/**
 * LEAVE REQUESTS (ADR-0039): for a student (from the parent or student in the portal, or typed
 * in by staff from a letter) or for a staff member (their own). An approver at the branch
 * approves or rejects them.
 *
 *   ask for your own leave, or a student's     attendance.leave.request (at the student's branch)
 *   parents / students in the portal           their own children / themselves only
 *   see requests                               attendance.leave.view or .approve at the branch
 *   approve / reject                           attendance.leave.approve at the branch (not your own)
 *   cancel                                     whoever asked, while it is pending
 *
 * Approving puts "On leave" (source LEAVE) on the working days of the request that have passed,
 * where the person was absent or not marked; a "Present" mark is kept (they came after all).
 * Future days: the register offers "On leave" for them, and devices never overwrite leave.
 */
import { AcademicClient } from '@app/common/clients/academic.client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AttendanceLeaveRequest, Prisma } from '@eduplatform/prisma-attendance';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, can, reachOf } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '@app/common/audit/audit.service';
import { assertBranchInUse } from '@app/common/academic/places';
import { StudentsClient } from '@app/common/clients/students.client';
import { IdentityClient } from '@app/common/clients/identity.client';
import { AttendanceSettingsService } from './attendance-settings.service';
import { PortalLeaveDto } from '@app/common/dto/portal-leave.dto';
import { CreateLeaveDto, DecideLeaveDto, LeaveQuery } from './dto/leave.dto';
import { currentRecords, saveMark, saveStaffMark } from './records';
import { daysBefore, isoDay, parseDay, todayIn } from './working-days';

@Injectable()
export class LeaveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly settings: AttendanceSettingsService,
    private readonly students: StudentsClient,
    private readonly staff: IdentityClient,
    private readonly events: EventEmitter2,
    private readonly academic: AcademicClient,
  ) {}

  /** Staff asking for their own leave, or for a student's. */
  create(organizationId: string, dto: CreateLeaveDto, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      if (dto.person === 'STUDENT') {
        if (!dto.studentId) throw new BadRequestException('Choose the student');
        const student = await this.students.find(organizationId, dto.studentId);
        if (!student) throw new NotFoundException('Student not found');
        assertCan(actor, 'attendance.leave.request', { branchId: student.branchId });
        return this.insert(db, organizationId, actor, dto, {
          person: 'STUDENT',
          studentId: student.id,
          personName: student.fullName,
          branchId: student.branchId,
        });
      }
      const mine = (await this.staff.staffBranches(actor.organizationId!, actor.id)).filter((b) =>
        can(actor, 'attendance.leave.request', { branchId: b }),
      );
      const branchId = dto.branchId ?? (mine.length === 1 ? mine[0] : undefined);
      if (!branchId || !mine.includes(branchId)) {
        throw new BadRequestException(
          mine.length > 1 ? 'Choose your branch' : 'You have no branch to ask leave at',
        );
      }
      return this.insert(db, organizationId, actor, dto, {
        person: 'STAFF',
        userId: actor.id,
        personName: actor.name,
        branchId,
      });
    });
  }

  /** A parent or student asks for leave in the portal (the controller checked the link). */
  createForPortal(actor: CurrentUser, studentId: string, dto: PortalLeaveDto) {
    const organizationId = actor.organizationId!;
    return this.prisma.forOrganization(organizationId, async (db) => {
      const student = await this.students.find(organizationId, studentId);
      if (!student) throw new NotFoundException('Student not found');
      return this.insert(db, organizationId, actor, dto, {
        person: 'STUDENT',
        studentId: student.id,
        personName: student.fullName,
        branchId: student.branchId,
      });
    });
  }

  /** Requests the user may see: at branches where they view / approve leave, and their own. */
  list(organizationId: string, query: LeaveQuery, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const reach = [
        reachOf(actor, 'attendance.leave.view'),
        reachOf(actor, 'attendance.leave.approve'),
      ];
      const everywhere = reach.some((r) => r.everywhere);
      const branchIds = reach.flatMap((r) => (r.everywhere ? [] : r.branchIds));
      // Prisma reads an empty object inside OR as "no match", so "everywhere" is no filter at all.
      const visible: Prisma.AttendanceLeaveRequestWhereInput =
        query.mine === 'true'
          ? { requestedBy: actor.id }
          : everywhere
            ? {}
            : { OR: [{ requestedBy: actor.id }, { branchId: { in: branchIds } }] };
      const rows = await db.attendanceLeaveRequest.findMany({
        where: {
          organizationId,
          ...visible,
          ...(query.status ? { status: query.status } : {}),
          ...(query.branchId ? { branchId: query.branchId } : {}),
        },
        orderBy: [{ status: 'asc' }, { fromDate: 'desc' }],
        take: 300,
      });
      return rows.map((r) => ({
        ...this.view(r),
        canDecide:
          r.status === 'PENDING' &&
          r.requestedBy !== actor.id &&
          can(actor, 'attendance.leave.approve', { branchId: r.branchId }),
        canCancel: r.status === 'PENDING' && r.requestedBy === actor.id,
      }));
    });
  }

  /** A student's requests, for the portal. */
  forStudent(organizationId: string, studentId: string) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const rows = await db.attendanceLeaveRequest.findMany({
        where: { organizationId, studentId },
        orderBy: { fromDate: 'desc' },
        take: 50,
      });
      return rows.map((r) => this.view(r));
    });
  }

  async approve(organizationId: string, id: string, dto: DecideLeaveDto, actor: CurrentUser) {
    const result = await this.prisma.forOrganization(
      organizationId,
      async (db) => {
        const request = await this.findPending(db, organizationId, id, actor);
        const applied = await this.apply(db, organizationId, request, actor);
        const after = await db.attendanceLeaveRequest.update({
          where: { id },
          data: {
            status: 'APPROVED',
            decidedBy: actor.id,
            decidedByName: actor.name,
            decidedAt: new Date(),
            decisionNote: dto.note?.trim() || null,
          },
        });
        await this.audit.log(db, actor, {
          action: 'approve leave',
          entity: 'leave_request',
          entityId: id,
          branchId: request.branchId,
          details: {
            person: request.personName,
            from: isoDay(request.fromDate),
            to: isoDay(request.toDate),
            daysMarked: applied,
          },
        });
        return { ...this.view(after), daysMarked: applied };
      },
      { timeoutMs: 30_000 },
    );
    this.events.emit('attendance.leave.decided', { organizationId, id, status: 'APPROVED' });
    return result;
  }

  async reject(organizationId: string, id: string, dto: DecideLeaveDto, actor: CurrentUser) {
    const result = await this.prisma.forOrganization(organizationId, async (db) => {
      const request = await this.findPending(db, organizationId, id, actor);
      const after = await db.attendanceLeaveRequest.update({
        where: { id },
        data: {
          status: 'REJECTED',
          decidedBy: actor.id,
          decidedByName: actor.name,
          decidedAt: new Date(),
          decisionNote: dto.note?.trim() || null,
        },
      });
      await this.audit.log(db, actor, {
        action: 'reject leave',
        entity: 'leave_request',
        entityId: id,
        branchId: request.branchId,
        details: { person: request.personName, note: dto.note },
      });
      return this.view(after);
    });
    this.events.emit('attendance.leave.decided', { organizationId, id, status: 'REJECTED' });
    return result;
  }

  cancel(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const request = await db.attendanceLeaveRequest.findFirst({ where: { id, organizationId } });
      if (!request || request.requestedBy !== actor.id) {
        throw new NotFoundException('Leave request not found');
      }
      if (request.status !== 'PENDING') {
        throw new BadRequestException('Only a pending request can be cancelled');
      }
      const after = await db.attendanceLeaveRequest.update({
        where: { id },
        data: { status: 'CANCELLED' },
      });
      await this.audit.log(db, actor, {
        action: 'cancel leave',
        entity: 'leave_request',
        entityId: id,
        branchId: request.branchId,
        details: { person: request.personName },
      });
      return this.view(after);
    });
  }

  // --- Helpers -----------------------------------------------------------------------------------

  private async insert(
    db: Db,
    organizationId: string,
    actor: CurrentUser,
    dto: PortalLeaveDto,
    who: {
      person: 'STUDENT' | 'STAFF';
      studentId?: string;
      userId?: string;
      personName: string;
      branchId: string;
    },
  ) {
    const from = parseDay(dto.fromDate);
    const to = parseDay(dto.toDate);
    if (!from || !to || from > to) throw new BadRequestException('Choose valid dates');
    if ((to.getTime() - from.getTime()) / 86_400_000 > 90) {
      throw new BadRequestException('A leave request can be at most 90 days');
    }
    await assertBranchInUse(this.academic, organizationId, who.branchId);
    const settings = await this.settings.effective(db, organizationId, who.branchId);
    const today = todayIn(settings.timeZone);
    if (dto.fromDate < daysBefore(today, settings.lockDays)) {
      throw new BadRequestException(`Leave can be asked at most ${settings.lockDays} day(s) back`);
    }
    const overlap = await db.attendanceLeaveRequest.findFirst({
      where: {
        organizationId,
        status: { in: ['PENDING', 'APPROVED'] },
        ...(who.studentId ? { studentId: who.studentId } : { userId: who.userId }),
        fromDate: { lte: to },
        toDate: { gte: from },
      },
    });
    if (overlap) {
      throw new BadRequestException(
        `There is already a ${overlap.status.toLowerCase()} request from ${isoDay(overlap.fromDate)} to ${isoDay(overlap.toDate)}`,
      );
    }
    const request = await db.attendanceLeaveRequest.create({
      data: {
        organizationId,
        branchId: who.branchId,
        person: who.person,
        studentId: who.studentId ?? null,
        userId: who.userId ?? null,
        personName: who.personName,
        fromDate: from,
        toDate: to,
        halfDay: dto.halfDay ?? false,
        reason: dto.reason.trim(),
        requestedBy: actor.id,
        requestedByName: actor.name,
      },
    });
    await this.audit.log(db, actor, {
      action: 'request leave',
      entity: 'leave_request',
      entityId: request.id,
      branchId: who.branchId,
      details: { person: who.personName, from: dto.fromDate, to: dto.toDate },
    });
    return this.view(request);
  }

  private async findPending(db: Db, organizationId: string, id: string, actor: CurrentUser) {
    const request = await db.attendanceLeaveRequest.findFirst({ where: { id, organizationId } });
    if (!request || !can(actor, 'attendance.leave.approve', { branchId: request.branchId })) {
      throw new NotFoundException('Leave request not found');
    }
    if (request.requestedBy === actor.id || request.userId === actor.id) {
      throw new BadRequestException('Someone else must decide your own request');
    }
    if (request.status !== 'PENDING') {
      throw new BadRequestException(`This request is already ${request.status.toLowerCase()}`);
    }
    return request;
  }

  /** "On leave" on the passed working days where the person was absent or not marked. */
  private async apply(
    db: Db,
    organizationId: string,
    request: AttendanceLeaveRequest,
    actor: CurrentUser,
  ): Promise<number> {
    const settings = await this.settings.effective(db, organizationId, request.branchId);
    const today = parseDay(todayIn(settings.timeZone))!;
    const until = request.toDate < today ? request.toDate : today;
    if (request.fromDate > until) return 0;
    const days = await this.settings.workingDays(
      db,
      organizationId,
      request.branchId,
      request.fromDate,
      until,
    );
    const remark = `Leave: ${request.reason}`.slice(0, 200);
    let marked = 0;
    for (const day of days) {
      const date = parseDay(day)!;
      if (request.person === 'STUDENT') {
        const placement = await this.students.placementOn(organizationId, request.studentId!, date);
        if (!placement) continue;
        const current = (await currentRecords(db, [request.studentId!], date, 0)).get(
          request.studentId!,
        );
        if (current && current.status !== 'ABSENT') continue;
        await saveMark(
          db,
          organizationId,
          actor,
          {
            studentId: request.studentId!,
            classId: placement.classId,
            academicYearId: placement.academicYearId,
            branchId: placement.branchId,
            date,
            period: 0,
            status: 'ON_LEAVE',
            remark,
            source: 'LEAVE',
          },
          current,
          'Leave approved',
        );
        marked++;
      } else {
        const current = await db.attendanceStaffRecord.findFirst({
          where: { userId: request.userId!, date, isCurrent: true },
        });
        if (current && current.status !== 'ABSENT') continue;
        await saveStaffMark(
          db,
          organizationId,
          actor,
          {
            userId: request.userId!,
            branchId: request.branchId,
            date,
            status: 'ON_LEAVE',
            remark,
            source: 'LEAVE',
          },
          'Leave approved',
        );
        marked++;
      }
    }
    return marked;
  }

  private view(r: AttendanceLeaveRequest) {
    return {
      id: r.id,
      branchId: r.branchId,
      person: r.person,
      studentId: r.studentId,
      userId: r.userId,
      personName: r.personName,
      fromDate: isoDay(r.fromDate),
      toDate: isoDay(r.toDate),
      halfDay: r.halfDay,
      reason: r.reason,
      status: r.status,
      requestedByName: r.requestedByName,
      decidedByName: r.decidedByName,
      decidedAt: r.decidedAt,
      decisionNote: r.decisionNote,
      createdAt: r.createdAt,
    };
  }
}
