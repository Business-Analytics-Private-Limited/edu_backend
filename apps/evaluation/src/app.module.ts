/**
 * THE EVALUATION SERVICE (ADR-0035, ADR-0037, ADR-0040): exam types, exams, marks (by hand and
 * by upload), results, grading schemes, report cards and overviews.
 *   /api/v1/exam-types, /exams…, /grading-schemes…, /report-card-settings…   the screens
 *   /internal/organizations/:id/…                                             for other services
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from '@app/common/audit/audit.module';
import { EventsModule } from '@app/common/events/events.module';
import { SERVICE_GUARDS } from '@app/common/guards/service-guards';
import { EvaluationModule } from './modules/evaluation/evaluation.module';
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
    EvaluationModule,
  ],
  providers: [...SERVICE_GUARDS],
})
export class AppModule {}
