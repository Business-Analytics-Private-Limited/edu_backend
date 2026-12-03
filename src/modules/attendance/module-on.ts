/**
 * For the few endpoints open to any staff user (@OrganizationUser), which the AccessGuard
 * doesn't check against the switched-on modules: 403 when the organization doesn't have
 * Attendance. Endpoints with @RequirePermission('attendance...') get this check from the guard.
 */
import { ForbiddenException } from '@nestjs/common';
import type { CurrentUser } from '../../common/current-user';

export function assertAttendanceOn(user: CurrentUser): void {
  if (!user.enabledModules.includes('attendance')) {
    throw new ForbiddenException('The Attendance module is not switched on for your organization');
  }
}
