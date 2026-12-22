/**
 * The academic structure and calendar, as other services read them (internal-academic.controller.ts,
 * AcademicClient, ADR-0040). Plain reads of one organization: who may see what is decided by the
 * service that asks, for the person it acts for.
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class InternalAcademicService {
  constructor(private readonly prisma: PrismaService) {}

  classes(organizationId: string) {
    return this.prisma.forOrganization(organizationId, (db) =>
      db.class.findMany({ where: { organizationId } }),
    );
  }

  academicYears(organizationId: string, ids?: string[]) {
    return this.prisma.forOrganization(organizationId, (db) =>
      db.academicYear.findMany({
        where: { organizationId, ...(ids && { id: { in: ids } }) },
        orderBy: { startsOn: 'asc' },
      }),
    );
  }

  /** The academic year that covers a day ({ year: null } when none does). */
  async yearOn(organizationId: string, date: Date) {
    const year = await this.prisma.forOrganization(organizationId, (db) =>
      db.academicYear.findFirst({
        where: { organizationId, startsOn: { lte: date }, endsOn: { gte: date } },
      }),
    );
    return { year };
  }

  subjects(organizationId: string, ids?: string[], activeOnly = false) {
    return this.prisma.forOrganization(organizationId, (db) =>
      db.subject.findMany({
        where: {
          organizationId,
          ...(ids && { id: { in: ids } }),
          ...(activeOnly && { isActive: true }),
        },
        orderBy: { name: 'asc' },
      }),
    );
  }

  chapters(organizationId: string, ids?: string[], activeOnly = false) {
    return this.prisma.forOrganization(organizationId, (db) =>
      db.chapter.findMany({
        where: {
          organizationId,
          ...(ids && { id: { in: ids } }),
          ...(activeOnly && { isActive: true }),
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
    );
  }

  classSubjects(organizationId: string) {
    return this.prisma.forOrganization(organizationId, (db) =>
      db.classSubject.findMany({
        where: { organizationId },
        select: { classId: true, subjectId: true },
      }),
    );
  }

  /** Holidays of the organization and of a branch that touch a date range. */
  holidays(organizationId: string, branchId: string, from: Date, to: Date) {
    return this.prisma.forOrganization(organizationId, (db) =>
      db.holiday.findMany({
        where: {
          organizationId,
          OR: [{ branchId: null }, { branchId }],
          startsOn: { lte: to },
          endsOn: { gte: from },
        },
        select: { name: true, startsOn: true, endsOn: true },
      }),
    );
  }
}
