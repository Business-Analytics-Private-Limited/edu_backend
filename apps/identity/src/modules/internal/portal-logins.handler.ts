/**
 * Removes the portal logins of deleted students and guardians ("portal.logins.remove", sent by
 * the Students service in the same transaction as the delete). Safe to repeat.
 */
import { Injectable, OnModuleInit } from '@nestjs/common';
import { EventHandlers } from '@app/common/events/event-handlers';
import type { PortalLoginsRemoved } from '@app/common/events/subscriptions';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PortalLoginsHandler implements OnModuleInit {
  constructor(
    private readonly events: EventHandlers,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit() {
    this.events.on('portal.logins.remove', (payload) =>
      this.remove(payload as PortalLoginsRemoved),
    );
  }

  async remove({ organizationId, studentIds, guardianIds }: PortalLoginsRemoved): Promise<void> {
    await this.prisma.forOrganization(organizationId, async (db) => {
      const logins = await db.user.findMany({
        where: {
          organizationId,
          kind: { not: 'STAFF' },
          OR: [{ studentId: { in: studentIds } }, { guardianId: { in: guardianIds } }],
        },
        select: { id: true },
      });
      const ids = logins.map((l) => l.id);
      await db.loginSession.deleteMany({ where: { userId: { in: ids } } });
      await db.user.deleteMany({ where: { id: { in: ids } } });
    });
  }
}
