import { Module } from '@nestjs/common';
import { OrganizationAdminsController } from './organization-admins.controller';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

/** An organization's staff users, and the super admin's reset of an organization admin. */
@Module({
  controllers: [UsersController, OrganizationAdminsController],
  providers: [UsersService],
})
export class UsersModule {}
