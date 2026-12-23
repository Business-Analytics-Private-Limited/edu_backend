/**
 * Public exams (ADR-0042): board and entrance exam results of the college's students. The service
 * checks each permission again at the student's branch.
 *
 *   GET    /api/v1/public-exam-types                 evaluation.exam.view
 *   POST   /api/v1/public-exam-types                 evaluation.settings.update (organization)
 *   POST   /api/v1/public-exam-types/usual           evaluation.settings.update: adds the +2 ones
 *   PATCH  /api/v1/public-exam-types/:id             evaluation.settings.update
 *   DELETE /api/v1/public-exam-types/:id             evaluation.settings.update (without results)
 *   GET    /api/v1/public-exam-results?academicYearId=&typeId=&branchId=&search=   evaluation.marks.view
 *   POST   /api/v1/public-exam-results/upload        evaluation.marks.import (dryRun = check)
 *   DELETE /api/v1/public-exam-results/:id           evaluation.marks.import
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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CurrentUser as CurrentUserType } from '@app/common/current-user';
import { RequirePermission } from '@app/common/decorators/access.decorators';
import { CurrentUser, OrganizationId } from '@app/common/decorators/current-user.decorator';
import {
  CreatePublicExamTypeDto,
  PublicExamResultsQuery,
  UpdatePublicExamTypeDto,
  UploadPublicResultsDto,
} from './dto/public-exams.dto';
import { PublicExamsService } from './public-exams.service';

@ApiTags('Evaluation: public exams')
@ApiBearerAuth()
@Controller()
export class PublicExamsController {
  constructor(private readonly publicExams: PublicExamsService) {}

  @Get('public-exam-types')
  @RequirePermission('evaluation.exam.view')
  listTypes(@OrganizationId() organizationId: string) {
    return this.publicExams.listTypes(organizationId);
  }

  @Post('public-exam-types')
  @RequirePermission('evaluation.settings.update')
  createType(
    @OrganizationId() organizationId: string,
    @Body() body: CreatePublicExamTypeDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.publicExams.createType(organizationId, body, user);
  }

  /** Jr / Sr Inter IPE, betterment, JEE Main, JEE Advanced, EAMCET and NEET, with their papers. */
  @Post('public-exam-types/usual')
  @RequirePermission('evaluation.settings.update')
  addUsual(@OrganizationId() organizationId: string, @CurrentUser() user: CurrentUserType) {
    return this.publicExams.addUsual(organizationId, user);
  }

  @Patch('public-exam-types/:id')
  @RequirePermission('evaluation.settings.update')
  updateType(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdatePublicExamTypeDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.publicExams.updateType(organizationId, id, body, user);
  }

  @Delete('public-exam-types/:id')
  @RequirePermission('evaluation.settings.update')
  deleteType(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.publicExams.deleteType(organizationId, id, user);
  }

  @Get('public-exam-results')
  @RequirePermission('evaluation.marks.view')
  list(
    @OrganizationId() organizationId: string,
    @Query() query: PublicExamResultsQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.publicExams.list(organizationId, query, user);
  }

  @Post('public-exam-results/upload')
  @RequirePermission('evaluation.marks.import')
  @HttpCode(200)
  upload(
    @OrganizationId() organizationId: string,
    @Body() body: UploadPublicResultsDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.publicExams.upload(organizationId, body, user);
  }

  @Delete('public-exam-results/:id')
  @RequirePermission('evaluation.marks.import')
  deleteResult(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.publicExams.deleteResult(organizationId, id, user);
  }
}
