/**
 * Portal logins, given by staff on a student's page (ADR-0022). The logins themselves are kept
 * by the Identity service; this service checks the student and the guardian.
 *   POST   /api/v1/students/:id/portal-access            give the student or a guardian a login
 *   DELETE /api/v1/students/:id/portal-access/:userId    remove it
 */
import { Body, Controller, Delete, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CurrentUser as CurrentUserType } from '@app/common/current-user';
import { RequirePermission } from '@app/common/decorators/access.decorators';
import { CurrentUser, OrganizationId } from '@app/common/decorators/current-user.decorator';
import { GrantPortalAccessDto } from './dto/portal-access.dto';
import { PortalAccessService } from './portal-access.service';

@ApiTags('Portal')
@ApiBearerAuth()
@Controller('students/:id/portal-access')
export class PortalAccessController {
  constructor(private readonly access: PortalAccessService) {}

  @Post()
  @RequirePermission('students.student.update')
  grant(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: GrantPortalAccessDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.access.grant(organizationId, id, body, user);
  }

  @Delete(':userId')
  @RequirePermission('students.student.update')
  revoke(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.access.revoke(organizationId, id, userId, user);
  }
}
