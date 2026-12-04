/**
 * PORTAL LOGINS, managed by staff from a student's page.
 *
 *   - a STUDENT login is linked to the student's own record;
 *   - a PARENT login is linked to a GUARDIAN record, so the parent sees all of that guardian's
 *     children (siblings too) with one login.
 *
 * Rules: needs "students.student.update" at the student's branch and the portal module; one
 * login per student and per guardian; portal logins have no roles or permissions (ADR-0022).
 */
import { IdentityClient } from '@app/common/clients/identity.client';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '@app/common/audit/audit.service';
import { findVisibleStudent, placeOf } from '../students/placement';
import { GrantPortalAccessDto } from './dto/portal.dto';

@Injectable()
export class PortalAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly identity: IdentityClient,
  ) {}

  grant(organizationId: string, studentId: string, dto: GrantPortalAccessDto, actor: CurrentUser) {
    this.checkPortalOn(actor);
    return this.prisma.forOrganization(organizationId, async (db) => {
      const student = await findVisibleStudent(db, organizationId, studentId, actor);
      const place = placeOf(student);
      assertCan(actor, 'students.student.update', place);
      if (student.status !== 'ACTIVE') {
        throw new BadRequestException('Outgoing students have no portal access');
      }

      let name = student.fullName;
      let guardianId: string | undefined;
      if (dto.for === 'GUARDIAN') {
        if (!dto.guardianId) throw new BadRequestException('Choose the guardian');
        const relation = await db.studentGuardian.findFirst({
          where: { studentId, guardianId: dto.guardianId },
          include: { guardian: true },
        });
        if (!relation) throw new BadRequestException('That guardian is not linked to this student');
        name = relation.guardian.fullName;
        guardianId = dto.guardianId;
      }

      // Identity keeps logins; it refuses a second login for the same student or guardian.
      const created = await this.identity.createPortalLogin(
        organizationId,
        dto.for === 'STUDENT'
          ? { kind: 'STUDENT', studentId, name, email: dto.email, password: dto.password }
          : { kind: 'PARENT', guardianId, name, email: dto.email, password: dto.password },
        actor,
      );
      const user = {
        id: created.id,
        name: created.name,
        email: created.email,
        kind: created.kind,
        status: created.status,
      };
      await this.audit.log(db, actor, {
        action: 'grant portal access',
        entity: 'student',
        entityId: studentId,
        ...place,
        details: { login: user.email, for: user.kind, name },
      });
      return user;
    });
  }

  /** Removes a portal login of this student or of one of their guardians. */
  revoke(organizationId: string, studentId: string, userId: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const student = await findVisibleStudent(db, organizationId, studentId, actor);
      const place = placeOf(student);
      assertCan(actor, 'students.student.update', place);
      const login = await this.findLogin(db, organizationId, studentId, userId);
      await this.identity.deletePortalLogin(organizationId, login.id, actor);
      await this.audit.log(db, actor, {
        action: 'remove portal access',
        entity: 'student',
        entityId: studentId,
        ...place,
        details: { login: login.email },
      });
      return { removed: true };
    });
  }

  /** The login must be the student's or one of their guardians'. */
  private async findLogin(db: Db, organizationId: string, studentId: string, userId: string) {
    const guardians = await db.studentGuardian.findMany({
      where: { studentId },
      select: { guardianId: true },
    });
    const logins = await this.identity.portalLogins(organizationId, {
      studentIds: [studentId],
      guardianIds: guardians.map((g) => g.guardianId),
    });
    const login = logins.find((l) => l.id === userId);
    if (!login) throw new NotFoundException('Login not found for this student');
    return login;
  }

  private checkPortalOn(actor: CurrentUser) {
    if (!actor.enabledModules.includes('portal')) {
      throw new ForbiddenException('The parent and student portal is not switched on');
    }
  }
}
