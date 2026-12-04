/**
 * THE ACADEMIC SERVICE (ADR-0019, ADR-0030, ADR-0040): branches, academic years, the academic
 * structure, subjects, syllabus chapters and the calendar.
 *   /api/v1/branches, /super-admin/organizations/:id/branches…   branches
 *   /api/v1/academic/…, /subjects, /chapters, /calendar…          the academic screens
 *   /internal/organizations/:id/…                                 for other services
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from '@app/common/audit/audit.module';
import { EventsModule } from '@app/common/events/events.module';
import { SERVICE_GUARDS } from '@app/common/guards/service-guards';
import { AcademicModule } from './modules/academic/academic.module';
import { BranchesModule } from './modules/branches/branches.module';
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
    BranchesModule,
    AcademicModule,
  ],
  providers: [...SERVICE_GUARDS],
})
export class AppModule {}
