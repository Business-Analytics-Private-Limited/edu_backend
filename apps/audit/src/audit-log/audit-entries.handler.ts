/**
 * Stores the "audit.entry" events every service sends (libs/common AuditService.log).
 * The event's id becomes the entry's id, so an event delivered twice is stored once.
 */
import { Injectable, OnModuleInit } from '@nestjs/common';
import type { AuditEntryEvent } from '@app/common/audit/audit.service';
import { EventHandlers } from '@app/common/events/event-handlers';
import { Prisma } from '@eduplatform/prisma-audit';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditEntriesHandler implements OnModuleInit {
  constructor(
    private readonly events: EventHandlers,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit() {
    this.events.on('audit.entry', (payload, eventId) =>
      this.save(payload as AuditEntryEvent, eventId),
    );
  }

  async save(entry: AuditEntryEvent, eventId: string): Promise<void> {
    await this.prisma.forAllOrganizations((db) =>
      db.auditLog.createMany({
        data: [
          {
            id: eventId,
            organizationId: entry.organizationId,
            actorType: entry.actorType,
            actorId: entry.actorId,
            actorName: entry.actorName,
            branchId: entry.branchId,
            action: entry.action,
            entity: entry.entity,
            entityId: entry.entityId,
            details:
              entry.details === null ? Prisma.DbNull : (entry.details as Prisma.InputJsonValue),
            createdAt: new Date(entry.at),
          },
        ],
        skipDuplicates: true,
      }),
    );
  }
}
