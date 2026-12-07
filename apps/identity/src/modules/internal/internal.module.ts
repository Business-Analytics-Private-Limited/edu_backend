/**
 * Endpoints other services call to ask about people (ADR-0040).
 */
import { Module } from '@nestjs/common';
import { RolesModule } from '../roles/roles.module';
import { InternalController } from './internal.controller';
import { InternalService } from './internal.service';
import { PortalLoginsHandler } from './portal-logins.handler';
import { StaffLookupService } from './staff-lookup.service';

@Module({
  imports: [RolesModule],
  controllers: [InternalController],
  providers: [InternalService, StaffLookupService, PortalLoginsHandler],
})
export class InternalModule {}
