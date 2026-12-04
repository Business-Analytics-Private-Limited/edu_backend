/**
 * BRANCHES (ADR-0030).
 *
 *   GET    /api/v1/branches              platform.branch.view
 *   GET    /api/v1/branches/:id          platform.branch.view
 *   PATCH  /api/v1/branches/:id          platform.branch.update  (rename)
 *
 * The super admin only (ADR-0030):
 *   POST   /api/v1/super-admin/organizations/:id/branches
 *   POST   /api/v1/super-admin/organizations/:id/branches/:branchId/deactivate
 *   POST   /api/v1/super-admin/organizations/:id/branches/:branchId/activate
 *   DELETE /api/v1/super-admin/organizations/:id/branches/:branchId   (empty only)
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CurrentUser as CurrentUserType } from '@app/common/current-user';
import { RequirePermission, SuperAdminOnly } from '@app/common/decorators/access.decorators';
import { CurrentUser, OrganizationId } from '@app/common/decorators/current-user.decorator';
import { CreateBranchDto } from '@app/common/dto/create-branch.dto';
import { BranchesService } from './branches.service';
import { UpdateBranchDto } from './dto/branch.dto';

@ApiTags('Organization')
@ApiBearerAuth()
@Controller('branches')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get()
  @RequirePermission('platform.branch.view')
  list(@OrganizationId() organizationId: string, @CurrentUser() user: CurrentUserType) {
    return this.branches.listBranches(organizationId, user);
  }

  @Get(':id')
  @RequirePermission('platform.branch.view')
  get(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.branches.getBranch(organizationId, id, user);
  }

  @Patch(':id')
  @RequirePermission('platform.branch.update')
  update(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateBranchDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.branches.updateBranch(organizationId, id, body, user);
  }
}

@ApiTags('Super admin')
@ApiBearerAuth()
@SuperAdminOnly()
@Controller('super-admin/organizations/:id/branches')
export class SuperAdminBranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Post()
  add(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateBranchDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.branches.addBranch(id, body, user);
  }

  /** Closes a branch (ADR-0026); refused while current students study there. */
  @Post(':branchId/deactivate')
  @HttpCode(200)
  deactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.branches.deactivateBranch(id, branchId, user);
  }

  @Post(':branchId/activate')
  @HttpCode(200)
  activate(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.branches.activateBranch(id, branchId, user);
  }

  @Delete(':branchId')
  delete(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.branches.deleteBranch(id, branchId, user);
  }
}
