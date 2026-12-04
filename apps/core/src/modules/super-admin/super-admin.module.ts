import { Module } from '@nestjs/common';
import { RolesModule } from '../roles/roles.module';
import { OrganizationsService } from './organizations.service';
import { InternalOrganizationsController } from './internal-organizations.controller';
import { SuperAdminController } from './super-admin.controller';

/** The super admin area: organizations, their modules and branches. */
@Module({
  imports: [RolesModule],
  controllers: [SuperAdminController, InternalOrganizationsController],
  providers: [OrganizationsService],
})
export class SuperAdminModule {}
