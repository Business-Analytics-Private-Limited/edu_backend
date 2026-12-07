/**
 * The super admin's password reset for an organization's admins (ADR-0036):
 *   POST /api/v1/super-admin/organizations/:id/admins/:userId/reset-password
 * Lives here, with the users, although the rest of /super-admin/organizations is in Tenant.
 */
import { Controller, Header, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CurrentUser as CurrentUserType } from '@app/common/current-user';
import { CurrentUser } from '@app/common/decorators/current-user.decorator';
import { SuperAdminOnly } from '@app/common/decorators/access.decorators';
import { UsersService } from './users.service';

@ApiTags('Super admin')
@ApiBearerAuth()
@SuperAdminOnly()
@Controller('super-admin/organizations')
export class OrganizationAdminsController {
  constructor(private readonly users: UsersService) {}

  /** A new temporary password for one of the organization's admins, answered once. */
  @Post(':id/admins/:userId/reset-password')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  resetAdminPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.users.resetOrganizationAdminPassword(id, userId, user);
  }
}
