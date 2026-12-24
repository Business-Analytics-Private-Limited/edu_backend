/**
 * THE PORTAL SERVICE (ADR-0022, ADR-0040): what parents and students see, read from the services
 * that keep it (Students, Academic, Tenant, Attendance, Evaluation). It has no database of its
 * own: every answer is put together from the other services.
 *
 *   GET  /api/v1/portal/me, /portal/students/:id, …   (portal/portal.controller.ts)
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientsModule } from '@app/common/clients/clients.module';
import { SERVICE_GUARDS } from '@app/common/guards/service-guards';
import { PortalController } from './portal/portal.controller';
import { PortalService } from './portal/portal.service';
import { HealthModule } from '@app/common/health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    ClientsModule,
    HealthModule.forService(),
  ],
  controllers: [PortalController],
  providers: [PortalService, ...SERVICE_GUARDS],
})
export class AppModule {}
