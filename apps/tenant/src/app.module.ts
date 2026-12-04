/**
 * THE TENANT SERVICE (ADR-0040): organizations (the tenants), their settings and the modules
 * the super admin switched on for them.
 *   /api/v1/super-admin/dashboard, /modules, /organizations…   the super admin's screens
 *   /api/v1/organization, /organization/settings, /dashboard    an organization's own area
 *   /internal/organizations…                                     for other services
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from '@app/common/audit/audit.module';
import { EventsModule } from '@app/common/events/events.module';
import { SERVICE_GUARDS } from '@app/common/guards/service-guards';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { OrganizationModule } from './modules/own-organization/organization.module';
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
    AuditModule,
    OrganizationsModule,
    OrganizationModule,
  ],
  providers: [...SERVICE_GUARDS],
})
export class AppModule {}
