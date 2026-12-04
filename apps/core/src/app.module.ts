/**
 * THE ROOT MODULE: lists everything the app is made of.
 *
 * Every request goes through, in this order:
 *   1. RequestLoggerMiddleware   logs the request
 *   2. ThrottlerGuard            too many requests from one address? → 429
 *   3. CallerGuard               who is calling? (sent by the gateway) → 401
 *   4. AccessGuard               allowed? (the endpoint's decorator)   → 403
 *   5. the controller method → its service → the database
 *
 * To add a feature: create src/modules/<feature>/ (module, controller, service, dto) and add
 * its module to `imports` below.
 */
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerModule } from '@nestjs/throttler';
import { SERVICE_GUARDS } from '@app/common/guards/service-guards';
import { EventsModule } from '@app/common/events/events.module';
import { RequestLoggerMiddleware } from '@app/common/middleware/request-logger.middleware';
import { AcademicModule } from './modules/academic/academic.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { EvaluationModule } from './modules/evaluation/evaluation.module';
import { HealthModule } from './modules/health/health.module';
import { OrganizationModule } from './modules/organization/organization.module';
import { PortalModule } from './modules/portal/portal.module';
import { RolesModule } from './modules/roles/roles.module';
import { StudentsModule } from './modules/students/students.module';
import { SuperAdminModule } from './modules/super-admin/super-admin.module';
import { UsersModule } from './modules/users/users.module';
import { PrismaModule } from './prisma/prisma.module';
import { PrismaService } from './prisma/prisma.service';

@Module({
  imports: [
    // Reads .env into process.env and makes ConfigService available everywhere.
    ConfigModule.forRoot({ isGlobal: true }),
    // Default limit: 300 requests per minute per address (login routes have a lower limit).
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    // Modules tell each other things through events, e.g. "student.deleting" (ADR-0039).
    EventEmitterModule.forRoot(),
    PrismaModule,
    // Sends core's events (audit entries, …) to other services through the outbox (ADR-0040).
    EventsModule.forService(PrismaService),
    AuditModule,

    // Features
    HealthModule,
    AuthModule,
    SuperAdminModule, // the super admin area
    OrganizationModule, // the tenant admin area
    UsersModule,
    AcademicModule,
    StudentsModule,
    AttendanceModule,
    EvaluationModule,
    PortalModule,
    RolesModule,
  ],
  providers: [
    // Guards run before every endpoint, in this order (libs/common/src/guards/service-guards.ts).
    ...SERVICE_GUARDS,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes('*path');
  }
}
