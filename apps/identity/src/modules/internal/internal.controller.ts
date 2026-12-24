/**
 * The Identity service's answers for other services (ADR-0040). Internal only: the gateway never
 * sends requests here.
 *
 *   POST   /internal/organizations/:id/setup                 roles and first admin of a new one
 *   DELETE /internal/organizations/:id                       undoes setup
 *   GET    /internal/organizations/users?ids=…               users per organization
 *   GET    /internal/organizations/:id/summary               users, roles, admins
 *   GET    /internal/organizations/:id/dashboard             staff numbers
 *   GET    /internal/organizations/:id/branches/:b/roles     roles given at a branch
 *   GET    /internal/organizations/:id/staff?branchId=       staff at a branch
 *   GET    /internal/organizations/:id/staff/:userId         one staff member
 *   GET    /internal/organizations/:id/staff/:userId/branches
 *   GET    /internal/organizations/:id/user-names?ids=…
 *   GET    /internal/emails?email=                           is the email taken?
 *   GET    /internal/stats                                   staff of every organization
 *   POST   /internal/organizations/:id/portal-logins         a parent's or student's login
 *   GET    /internal/organizations/:id/portal-logins?studentIds=&guardianIds=
 *   DELETE /internal/organizations/:id/portal-logins/:userId
 *   POST   /internal/organizations/:id/portal-logins/deactivate
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { CurrentUser as CurrentUserType } from '@app/common/current-user';
import { CurrentUser } from '@app/common/decorators/current-user.decorator';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { DashboardQuery, IdsQuery, toList } from '@app/common/dto/internal.dto';
import { InternalService } from './internal.service';

export class AdminDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(200)
  password: string;
}

export class SetupDto {
  @ValidateNested()
  @Type(() => AdminDto)
  admin: AdminDto;
}

export class EmailQuery {
  @IsString()
  email: string;
}

export class BranchQuery {
  @IsUUID()
  branchId: string;
}

export class PortalLoginDto {
  @IsIn(['PARENT', 'STUDENT'])
  kind: 'PARENT' | 'STUDENT';

  @IsOptional()
  @IsUUID()
  studentId?: string;

  @IsOptional()
  @IsUUID()
  guardianId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(200)
  password: string;
}

/** Students and guardians, each an optional list. */
export class LinkQuery {
  @IsOptional()
  @Transform(toList)
  @IsArray()
  @ArrayMaxSize(5000)
  @IsUUID('all', { each: true })
  studentIds?: string[];

  @IsOptional()
  @Transform(toList)
  @IsArray()
  @ArrayMaxSize(5000)
  @IsUUID('all', { each: true })
  guardianIds?: string[];
}

@ApiExcludeController()
@InternalOnly()
@Controller('internal')
export class InternalController {
  constructor(private readonly internal: InternalService) {}

  // Fixed paths first, so ":id" doesn't catch "users".
  @Get('organizations/users')
  userCounts(@Query() query: IdsQuery) {
    return this.internal.userCounts(query.ids);
  }

  @Post('organizations/:id/setup')
  setup(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SetupDto,
    @CurrentUser() actor: CurrentUserType,
  ) {
    return this.internal.setupOrganization(id, body.admin, actor);
  }

  @Delete('organizations/:id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.internal.removeOrganization(id);
  }

  @Get('organizations/:id/summary')
  summary(@Param('id', ParseUUIDPipe) id: string) {
    return this.internal.organizationSummary(id);
  }

  @Get('organizations/:id/dashboard')
  dashboard(@Param('id', ParseUUIDPipe) id: string, @Query() query: DashboardQuery) {
    return this.internal.dashboard(id, query.wholeOrganization ? null : (query.branchIds ?? []));
  }

  @Get('organizations/:id/branches/:branchId/roles')
  rolesAtBranch(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
  ) {
    return this.internal.rolesAtBranch(id, branchId);
  }

  @Get('organizations/:id/staff')
  staffAtBranch(@Param('id', ParseUUIDPipe) id: string, @Query() query: BranchQuery) {
    return this.internal.staffAtBranch(id, query.branchId);
  }

  @Get('organizations/:id/staff/:userId/branches')
  staffBranches(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.internal.staffBranches(id, userId);
  }

  @Get('organizations/:id/staff/:userId')
  findStaff(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.internal.findStaff(id, userId);
  }

  @Get('organizations/:id/user-names')
  userNames(@Param('id', ParseUUIDPipe) id: string, @Query() query: IdsQuery) {
    return this.internal.userNames(id, query.ids);
  }

  @Get('emails')
  emailInUse(@Query() query: EmailQuery) {
    return this.internal.emailInUse(query.email);
  }

  @Get('stats')
  stats() {
    return this.internal.stats();
  }

  @Post('organizations/:id/portal-logins/deactivate')
  @HttpCode(200)
  deactivate(@Param('id', ParseUUIDPipe) id: string, @Body() body: LinkQuery) {
    return this.internal.deactivatePortalLogins(id, body.studentIds ?? [], body.guardianIds ?? []);
  }

  @Post('organizations/:id/portal-logins')
  createPortalLogin(@Param('id', ParseUUIDPipe) id: string, @Body() body: PortalLoginDto) {
    return this.internal.createPortalLogin(id, body);
  }

  @Get('organizations/:id/portal-logins')
  portalLogins(@Param('id', ParseUUIDPipe) id: string, @Query() query: LinkQuery) {
    return this.internal.portalLogins(id, query.studentIds ?? [], query.guardianIds ?? []);
  }

  @Delete('organizations/:id/portal-logins/:userId')
  @HttpCode(204)
  async deletePortalLogin(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    await this.internal.deletePortalLogin(id, userId);
  }
}
