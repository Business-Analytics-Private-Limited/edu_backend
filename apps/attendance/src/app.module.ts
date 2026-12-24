/**
 * THE ATTENDANCE SERVICE (ADR-0039, ADR-0040): settings, periods, working days, shifts, student
 * and staff registers, leave requests, CSV imports, biometric devices and their punches,
 * low-attendance alerts, reports and dashboards. Its own database, eduplatform_attendance.
 *
 * Students, staff, branches, sections and holidays come from their services through the clients
 * (StudentsClient, IdentityClient, AcademicClient, TenantClient).
 *
 * Every request goes through, in this order:
 *   1. ThrottlerGuard            too many requests from one address? → 429
 *   2. CallerGuard               who is calling? (sent by the gateway) → 401
 *   3. AccessGuard               allowed? (the endpoint's decorator)   → 403
 *   4. the controller method → its service → the database
 * Biometric devices call /iclock/... and /api/v1/attendance/devices/punches with their own key.
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from '@app/common/audit/audit.module';
import { ClientsModule } from '@app/common/clients/clients.module';
import { EventsModule } from '@app/common/events/events.module';
import { SERVICE_GUARDS } from '@app/common/guards/service-guards';
import { HealthModule } from '@app/common/health/health.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { PrismaModule } from './prisma/prisma.module';
import { PrismaService } from './prisma/prisma.service';

@Module({
  imports: [
    // Reads .env into process.env and makes ConfigService available everywhere.
    ConfigModule.forRoot({ isGlobal: true }),
    // Default limit: 300 requests per minute per address.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    // Inside the service: "attendance.low", "attendance.leave.decided" (for notifications later).
    EventEmitterModule.forRoot(),
    PrismaModule,
    // Sends this service's events (audit entries, …) to other services through the outbox.
    EventsModule.forService(PrismaService),
    HealthModule.forService(PrismaService),
    ClientsModule,
    AuditModule,

    // Features
    AttendanceModule,
  ],
  providers: [
    // Guards run before every endpoint, in this order (libs/common/src/guards/service-guards.ts).
    ...SERVICE_GUARDS,
  ],
})
export class AppModule {}
