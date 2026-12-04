/**
 * Branch facts other services need (ADR-0040). Internal only: the gateway never sends requests
 * here.
 *
 *   GET    /internal/organizations/:id/branches?ids=      the organization's branches
 *   GET    /internal/organizations/:id/branches/:branchId one branch (404 if not theirs)
 *   POST   /internal/organizations/:id/setup              a new organization's structure, branches
 *   DELETE /internal/organizations/:id                    undo setup
 *   POST   /internal/organizations/:id/change-type        before the type changes
 *   GET    /internal/organizations/:id/summary            branches and number of sections
 *   GET    /internal/organizations/branch-counts?ids=     branches per organization
 *   GET    /internal/stats                                branches of every organization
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
import { Type } from 'class-transformer';
import { IsArray, IsIn, ValidateNested } from 'class-validator';
import type { CurrentUser as CurrentUserType } from '@app/common/current-user';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { CurrentUser } from '@app/common/decorators/current-user.decorator';
import { CreateBranchDto } from '@app/common/dto/create-branch.dto';
import { IdsQuery, OptionalIdsQuery } from '@app/common/dto/internal.dto';
import type { OrganizationType } from '@app/common/organization-types';
import { BranchesService } from './branches.service';

const TYPES = ['SCHOOL', 'INTERMEDIATE', 'DEGREE', 'ENGINEERING'];

export class SetupDto {
  @IsIn(TYPES)
  type: OrganizationType;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateBranchDto)
  branches: CreateBranchDto[];
}

export class ChangeTypeDto {
  @IsIn(TYPES)
  type: OrganizationType;
}

@ApiExcludeController()
@InternalOnly()
@Controller('internal')
export class InternalBranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get('organizations/branch-counts')
  branchCounts(@Query() query: IdsQuery) {
    return this.branches.branchCounts(query.ids);
  }

  @Get('stats')
  stats() {
    return this.branches.stats();
  }

  @Get('organizations/:id/branches')
  list(@Param('id', ParseUUIDPipe) id: string, @Query() query: OptionalIdsQuery) {
    return this.branches.branches(id, query.ids);
  }

  @Get('organizations/:id/branches/:branchId')
  one(@Param('id', ParseUUIDPipe) id: string, @Param('branchId', ParseUUIDPipe) branchId: string) {
    return this.branches.branch(id, branchId);
  }

  @Post('organizations/:id/setup')
  @HttpCode(204)
  async setup(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SetupDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    await this.branches.setupOrganization(id, body.type, body.branches, user);
  }

  @Delete('organizations/:id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.branches.removeOrganization(id);
  }

  @Post('organizations/:id/change-type')
  @HttpCode(204)
  async changeType(@Param('id', ParseUUIDPipe) id: string, @Body() body: ChangeTypeDto) {
    await this.branches.changeType(id, body.type);
  }

  @Get('organizations/:id/summary')
  summary(@Param('id', ParseUUIDPipe) id: string) {
    return this.branches.organizationSummary(id);
  }
}
