import { Module } from '@nestjs/common';
import { InternalOrganizationsController } from './internal-organizations.controller';
import { OrganizationsInternalService } from './organizations-internal.service';
import { OrganizationsService } from './organizations.service';
import { SuperAdminController } from './super-admin.controller';

/** Organizations: the super admin's screens, and what other services ask about them. */
@Module({
  controllers: [SuperAdminController, InternalOrganizationsController],
  providers: [OrganizationsService, OrganizationsInternalService],
})
export class OrganizationsModule {}
