/**
 * THE AUDIT SERVICE (ADR-0027, ADR-0040): keeps the audit log of every organization and of the
 * platform. Every other service sends its entries as "audit.entry" events; this service stores
 * them and shows them:
 *   GET /api/v1/audit-logs               an organization's log (audit.log.view)
 *   GET /api/v1/super-admin/audit-logs   everything, for the super admin
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { EventsModule } from '@app/common/events/events.module';
import { SERVICE_GUARDS } from '@app/common/guards/service-guards';
import { AuditEntriesHandler } from './audit-log/audit-entries.handler';
import { AuditLogController } from './audit-log/audit-log.controller';
import { PlatformAuditController } from './audit-log/platform-audit.controller';
import { PrismaModule } from './prisma/prisma.module';
import { PrismaService } from './prisma/prisma.service';
import { HealthModule } from '@app/common/health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    PrismaModule,
    EventsModule.forService(PrismaService),
    HealthModule.forService(PrismaService),
  ],
  controllers: [AuditLogController, PlatformAuditController],
  providers: [AuditEntriesHandler, ...SERVICE_GUARDS],
})
export class AppModule {}
