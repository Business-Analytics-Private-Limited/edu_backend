/**
 * STUDENT LOOKUPS FOR OTHER SERVICES (ADR-0039, ADR-0040). Attendance, Evaluation and the Portal
 * read students, their placements and their guardians only through these methods (over HTTP:
 * internal-students.controller.ts, StudentsClient), never through the students tables.
 *
 * Plain reads of one organization: who may see what is decided by the service that asks.
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface PlacedStudent {
  studentId: string;
  fullName: string;
  admissionNo: string;
  rollNo: string | null;
}

/** Placements that cover a day: started on or before it, and not ended before it. */
export function coversDay(date: Date) {
  return {
    enrolledOn: { lte: date },
    OR: [{ endedOn: null }, { endedOn: { gte: date } }],
  };
}

/** Roll number order (numbers as numbers), then name. */
export function byRoll(a: PlacedStudent, b: PlacedStudent): number {
  return (
    (a.rollNo ?? '~').localeCompare(b.rollNo ?? '~', undefined, { numeric: true }) ||
    a.fullName.localeCompare(b.fullName)
  );
}

/** What a parent or student may see of a student (the portal). */
const PORTAL_FIELDS = {
  id: true,
  fullName: true,
  surname: true,
  admissionNo: true,
  dateOfBirth: true,
  status: true,
  branchId: true,
  enrolments: {
    orderBy: [{ enrolledOn: 'desc' as const }, { createdAt: 'desc' as const }],
    take: 1,
    select: { rollNo: true, classId: true, academicYearId: true },
  },
};

@Injectable()
export class StudentLookupService {
  constructor(private readonly prisma: PrismaService) {}

  /** The students placed in a section on a day (ADR-0030), in roll number order. */
  placedIn(organizationId: string, classId: string, academicYearId: string, date: Date) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const enrolments = await db.enrolment.findMany({
        where: { organizationId, classId, academicYearId, ...coversDay(date) },
        include: { student: { select: { id: true, fullName: true, admissionNo: true } } },
      });
      return enrolments
        .map((e) => ({
          studentId: e.student.id,
          fullName: e.student.fullName,
          admissionNo: e.student.admissionNo,
          rollNo: e.rollNo,
        }))
        .sort(byRoll);
    });
  }

  /** How many students each section of a branch has on a day: { classId: count }. */
  countsBySection(organizationId: string, branchId: string, academicYearId: string, date: Date) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const rows = await db.enrolment.groupBy({
        by: ['classId'],
        where: { organizationId, academicYearId, branchId, ...coversDay(date) },
        _count: { _all: true },
      });
      return Object.fromEntries(rows.map((r) => [r.classId, r._count._all]));
    });
  }

  /** How many students each section of some branches has on a day: [{ branchId, classId, count }]. */
  countsAtBranches(
    organizationId: string,
    branchIds: string[],
    academicYearId: string,
    date: Date,
  ) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const rows = await db.enrolment.groupBy({
        by: ['branchId', 'classId'],
        where: { organizationId, academicYearId, branchId: { in: branchIds }, ...coversDay(date) },
        _count: { _all: true },
      });
      return rows.map((r) => ({ branchId: r.branchId, classId: r.classId, count: r._count._all }));
    });
  }

  /** Where a student was placed on a day: section, branch, year ({ placement: null } = not placed). */
  async placementOn(organizationId: string, studentId: string, date: Date) {
    const placement = await this.prisma.forOrganization(organizationId, (db) =>
      db.enrolment.findFirst({
        where: { organizationId, studentId, ...coversDay(date) },
        orderBy: { enrolledOn: 'desc' },
        select: { classId: true, branchId: true, academicYearId: true },
      }),
    );
    return { placement };
  }

  /** One student of the organization (any status) ({ student: null } when there is none). */
  async find(organizationId: string, studentId: string) {
    const student = await this.prisma.forOrganization(organizationId, (db) =>
      db.student.findFirst({
        where: { id: studentId, organizationId },
        select: { id: true, fullName: true, admissionNo: true, branchId: true, status: true },
      }),
    );
    return { student };
  }

  /** Students by id: name, admission number, branch. */
  many(organizationId: string, studentIds: string[]) {
    return this.prisma.forOrganization(organizationId, (db) =>
      db.student.findMany({
        where: { organizationId, id: { in: studentIds } },
        select: { id: true, fullName: true, admissionNo: true, branchId: true },
      }),
    );
  }

  /** Students by admission number (imports); `ignoreCase` for numbers typed by hand. */
  byAdmissionNos(organizationId: string, admissionNos: string[], ignoreCase = false) {
    return this.prisma.forOrganization(organizationId, (db) =>
      db.student.findMany({
        where: {
          organizationId,
          admissionNo: { in: admissionNos, ...(ignoreCase && { mode: 'insensitive' as const }) },
        },
        select: { id: true, fullName: true, admissionNo: true, branchId: true, status: true },
      }),
    );
  }

  /** The latest roll number of each student in a section: { studentId: rollNo }. */
  rollNos(organizationId: string, classId: string, studentIds: string[]) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const rows = await db.enrolment.findMany({
        where: { organizationId, classId, studentId: { in: studentIds } },
        orderBy: { enrolledOn: 'asc' },
        select: { studentId: true, rollNo: true },
      });
      return Object.fromEntries(rows.map((r) => [r.studentId, r.rollNo]));
    });
  }

  /** Current (ACTIVE) students of some branches (null = all), with their section on a day. */
  activeAt(organizationId: string, branchIds: string[] | null, date: Date) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const students = await db.student.findMany({
        where: {
          organizationId,
          status: 'ACTIVE',
          ...(branchIds ? { branchId: { in: branchIds } } : {}),
        },
        select: {
          id: true,
          fullName: true,
          admissionNo: true,
          branchId: true,
          enrolments: {
            where: coversDay(date),
            orderBy: { enrolledOn: 'desc' },
            take: 1,
            select: { classId: true, rollNo: true },
          },
        },
      });
      return students.map((s) => ({
        id: s.id,
        fullName: s.fullName,
        admissionNo: s.admissionNo,
        branchId: s.branchId,
        classId: s.enrolments[0]?.classId ?? null,
        rollNo: s.enrolments[0]?.rollNo ?? null,
      }));
    });
  }

  /** Guardians' phone numbers and emails, primary first, for alerts: { studentId: contact }. */
  contactsOf(organizationId: string, studentIds: string[]) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const links = await db.studentGuardian.findMany({
        where: { organizationId, studentId: { in: studentIds } },
        orderBy: { isPrimary: 'desc' },
        select: { studentId: true, guardian: { select: { phone: true, email: true } } },
      });
      const result: Record<string, { phone: string | null; email: string | null }> = {};
      for (const l of links) {
        const known = result[l.studentId];
        result[l.studentId] = {
          phone: known?.phone ?? l.guardian.phone,
          email: known?.email ?? l.guardian.email,
        };
      }
      return result;
    });
  }

  /**
   * Placements in some sections of a year that overlap a date range, oldest first, with the
   * student's name and admission number (an exam's participants, Evaluation).
   */
  placementsDuring(
    organizationId: string,
    academicYearId: string,
    classIds: string[],
    from: Date,
    to: Date,
  ) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const rows = await db.enrolment.findMany({
        where: {
          organizationId,
          academicYearId,
          classId: { in: classIds },
          enrolledOn: { lte: to },
          OR: [{ endedOn: null }, { endedOn: { gte: from } }],
        },
        include: { student: { select: { admissionNo: true, fullName: true } } },
        orderBy: { enrolledOn: 'asc' },
      });
      return rows.map((p) => ({
        studentId: p.studentId,
        admissionNo: p.student.admissionNo,
        fullName: p.student.fullName,
        rollNo: p.rollNo,
        classId: p.classId,
        branchId: p.branchId,
      }));
    });
  }

  /** Students as the portal shows them, with their latest placement (and guardians). */
  portalStudents(organizationId: string, studentIds: string[], withGuardians = false) {
    return this.prisma.forOrganization(organizationId, (db) =>
      db.student.findMany({
        where: { organizationId, id: { in: studentIds } },
        select: {
          ...PORTAL_FIELDS,
          ...(withGuardians && {
            guardians: {
              select: {
                relation: true,
                isPrimary: true,
                guardian: { select: { fullName: true, phone: true } },
              },
            },
          }),
        },
        orderBy: { fullName: 'asc' },
      }),
    );
  }
}
