/**
 * THE IDENTITY SERVICE (ADR-0040): who people are and what they may do.
 *   /api/v1/auth/…                     login, logout, password change, two-step login
 *   /api/v1/users, /roles               an organization's staff users and roles
 *   /api/v1/super-admin/role-templates  the predefined roles
 *   /api/v1/super-admin/organizations/:id/admins/:userId/reset-password
 *   /internal/callers/resolve           "who is calling?" for the gateway
 *   /internal/…                         staff, names and portal logins for other services
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from '@app/common/audit/audit.module';
import { EventsModule } from '@app/common/events/events.module';
import { SERVICE_GUARDS } from '@app/common/guards/service-guards';
import { AuthModule } from './modules/auth/auth.module';
import { InternalModule } from './modules/internal/internal.module';
import { RolesModule } from './modules/roles/roles.module';
import { UsersModule } from './modules/users/users.module';
import { PrismaModule } from './prisma/prisma.module';
import { PrismaService } from './prisma/prisma.service';
import { HealthModule } from '@app/common/health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Default limit: 300 requests per minute per address (login routes have a lower limit).
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    PrismaModule,
    EventsModule.forService(PrismaService),
    HealthModule.forService(PrismaService),
    AuditModule,
    AuthModule,
    UsersModule,
    RolesModule,
    InternalModule,
  ],
  providers: [...SERVICE_GUARDS],
})
export class AppModule {}
