/**
 * Helpers shared by the student services: which students a user may see, and the rules for
 * placing a student in a section (an enrolment, ADR-0030).
 */
import { publishEvent } from '@app/common/events/outbox';
import type { PortalLoginsRemoved } from '@app/common/events/subscriptions';
import { AcademicClient } from '@app/common/clients/academic.client';
import { IdentityClient } from '@app/common/clients/identity.client';
import { TenantClient } from '@app/common/clients/tenant.client';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@eduplatform/prisma-students';
import type { CurrentUser } from '@app/common/current-user';
import { reachOf } from '@app/common/scope';
import type { Db } from '../../prisma/prisma.service';
import { sectionLevel } from '@app/common/organization-types';
import { assertBranchInUse } from '@app/common/academic/places';

/** A student's place: the branch they study (or last studied) at. */
export function placeOf(student: { branchId: string }) {
  return { branchId: student.branchId };
}

/** Students the user may see: of their branches, or all ("students.student.view"). */
export function visibleStudentsWhere(
  organizationId: string,
  actor: CurrentUser,
): Prisma.StudentWhereInput {
  const reach = reachOf(actor, 'students.student.view');
  if (reach.everywhere) return { organizationId };
  return { organizationId, branchId: { in: reach.branchIds } };
}

/** The student, or 404 if they don't exist or the user may not see them. */
export async function findVisibleStudent(
  db: Db,
  organizationId: string,
  id: string,
  actor: CurrentUser,
) {
  const student = await db.student.findFirst({
    where: { ...visibleStudentsWhere(organizationId, actor), id },
  });
  if (!student) throw new NotFoundException('Student not found');
  return student;
}

/**
 * A student can be placed in a SECTION (a class of the last level, in use, at the given branch)
 * for an academic year of the organization that isn't closed.
 */
export async function checkPlacement(
  academic: AcademicClient,
  tenant: TenantClient,
  organizationId: string,
  branchId: string,
  wanted: { academicYearId: string; classId: string },
) {
  await assertBranchInUse(academic, organizationId, branchId);
  const [year, tree, organization] = await Promise.all([
    academic.academicYear(organizationId, wanted.academicYearId),
    academic.classTree(organizationId),
    tenant.organization(organizationId),
  ]);
  if (!year) throw new BadRequestException("The academic year must be one of the organization's");
  if (year.status === 'CLOSED') throw new BadRequestException('That academic year is closed');

  const section = tree.get(wanted.classId);
  const parent = section?.parentId ? tree.get(section.parentId) : undefined;
  if (!section || section.level !== sectionLevel(organization.type)) {
    throw new BadRequestException(
      `Students are placed in a ${organization.levelNames.at(-1)?.toLowerCase() ?? 'section'}`,
    );
  }
  if (section.branchId !== branchId) {
    throw new BadRequestException("The section must be one of the branch's sections");
  }
  if (!section.isActive || !parent?.isActive) {
    throw new BadRequestException(`${section.name} is not in use`);
  }
  return { year, section };
}

/** "2026-06-01" -> Date; refuses a day before another day (e.g. a change before the placement). */
export function effectiveDay(value: string, notBefore?: Date): Date {
  const date = new Date(`${value}T00:00:00Z`);
  if (notBefore && date < notBefore) {
    throw new BadRequestException(
      `The date must be on or after ${notBefore.toISOString().slice(0, 10)}`,
    );
  }
  return date;
}

/** The day before a date: an enrolment that is left on `day` ends the day before. */
export function dayBefore(day: Date): Date {
  const d = new Date(day);
  d.setUTCDate(d.getUTCDate() - 1);
  return d;
}

/**
 * An OUTGOING student loses portal access (ADR-0030): their own login, and the logins of parents
 * who have no other current child. The logins are kept by Identity. Returns how many were closed.
 */
export async function closePortalLogins(
  db: Db,
  identity: IdentityClient,
  organizationId: string,
  studentId: string,
): Promise<number> {
  const links = await db.studentGuardian.findMany({
    where: { studentId },
    select: {
      guardianId: true,
      guardian: { select: { students: { select: { studentId: true, student: true } } } },
    },
  });
  const guardianIds = links
    .filter(
      (link) =>
        !link.guardian.students.some(
          (s) => s.studentId !== studentId && s.student.status === 'ACTIVE',
        ),
    )
    .map((link) => link.guardianId);
  return identity.deactivatePortalLogins(organizationId, { studentIds: [studentId], guardianIds });
}

/**
 * Who holds a roll number among the students CURRENTLY in a section (roll numbers are unique
 * there, ADR-0030), or null. `exceptEnrolmentId` = the placement being changed itself.
 */
export async function rollHolder(
  db: Db,
  academicYearId: string,
  classId: string,
  rollNo: string | null | undefined,
  exceptEnrolmentId?: string,
): Promise<string | null> {
  if (!rollNo) return null;
  const taken = await db.enrolment.findFirst({
    where: {
      academicYearId,
      classId,
      rollNo,
      status: 'ACTIVE',
      ...(exceptEnrolmentId && { id: { not: exceptEnrolmentId } }),
    },
    select: { student: { select: { fullName: true } } },
  });
  return taken ? taken.student.fullName : null;
}

/** Refuses a roll number that a current student of the section already has, saying who. */
export async function assertRollFree(
  db: Db,
  academicYearId: string,
  classId: string,
  rollNo: string | null | undefined,
  exceptEnrolmentId?: string,
) {
  const holder = await rollHolder(db, academicYearId, classId, rollNo, exceptEnrolmentId);
  if (holder) {
    throw new ConflictException(
      `Roll number ${rollNo} is already used in this section by ${holder}`,
    );
  }
}

/**
 * After students or guardians were deleted: their portal logins go too (Identity, through an
 * event in the same transaction). Guardians that still exist (they have other children) keep
 * their login.
 */
export async function removePortalLogins(
  db: Db,
  organizationId: string,
  studentIds: string[],
  guardianIds: string[],
): Promise<void> {
  const remaining = await db.guardian.findMany({
    where: { id: { in: guardianIds } },
    select: { id: true },
  });
  const gone = guardianIds.filter((id) => !remaining.some((g) => g.id === id));
  if (!studentIds.length && !gone.length) return;
  const payload: PortalLoginsRemoved = { organizationId, studentIds, guardianIds: gone };
  await publishEvent(db, 'portal.logins.remove', payload);
}
