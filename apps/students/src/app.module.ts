/**
 * THE STUDENTS SERVICE (ADR-0020, ADR-0023, ADR-0030, ADR-0040): students, guardians, placements,
 * imports, promotions, documents and the staff's side of portal logins.
 *   /api/v1/students/…, /guardians…, /document-types…   the students screens
 *   /internal/organizations/:id/…                        for other services
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from '@app/common/audit/audit.module';
import { EventsModule } from '@app/common/events/events.module';
import { SERVICE_GUARDS } from '@app/common/guards/service-guards';
import { StudentsModule } from './modules/students/students.module';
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
    StudentsModule,
  ],
  providers: [...SERVICE_GUARDS],
})
export class AppModule {}
