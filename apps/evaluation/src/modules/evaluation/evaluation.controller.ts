/**
 * THE EVALUATION MODULE, part 1 (ADR-0035): exam types, exams with subjects, marks entry and CSV
 * upload, results. Works only when the Evaluation module is switched on. The services check each
 * permission again at the exam's / section's / student's branch.
 *
 *   GET    /api/v1/exam-types                          evaluation.exam.view
 *   POST   /api/v1/exam-types                          evaluation.settings.update (organization)
 *   PATCH  /api/v1/exam-types/:id                      evaluation.settings.update
 *   DELETE /api/v1/exam-types/:id                      evaluation.settings.update
 *
 *   GET    /api/v1/exams?academicYearId=&branchId=&examTypeId=&status=   evaluation.exam.view
 *   GET    /api/v1/exams/subject-options?classId=&branchId=  evaluation.exam.create
 *   POST   /api/v1/exams                               evaluation.exam.create
 *   GET    /api/v1/exams/:id                           evaluation.exam.view
 *   PATCH  /api/v1/exams/:id                           evaluation.exam.update
 *   DELETE /api/v1/exams/:id                           evaluation.exam.delete (only without marks)
 *   POST   /api/v1/exams/:id/lock | /unlock            evaluation.exam.update
 *
 *   GET    /api/v1/exams/:id/marks?sectionId=          evaluation.marks.view   (a section's grid)
 *   PUT    /api/v1/exams/:id/marks                     evaluation.marks.enter  (save by hand)
 *   POST   /api/v1/exams/:id/marks/upload              evaluation.marks.import (CSV rows; dryRun = check)
 *   GET    /api/v1/exams/:id/results?sectionId=        evaluation.marks.view
 *   GET    /api/v1/exams/:id/uploads                   evaluation.marks.view
 *   GET    /api/v1/marks-uploads/:id                   evaluation.marks.view
 *
 * Part 2 (ADR-0037):
 *   GET    /api/v1/grading-schemes                     evaluation.exam.view
 *   POST   /api/v1/grading-schemes                     evaluation.settings.update (organization)
 *   PATCH  /api/v1/grading-schemes/:id                 evaluation.settings.update
 *   DELETE /api/v1/grading-schemes/:id                 evaluation.settings.update (only if unused)
 *   GET    /api/v1/report-card-settings                evaluation.exam.view
 *   PUT    /api/v1/report-card-settings                evaluation.settings.update
 *   GET    /api/v1/report-card-settings/logo           evaluation.exam.view
 *   PUT    /api/v1/report-card-settings/logo           evaluation.settings.update (PNG / JPG, 5 MB)
 *   DELETE /api/v1/report-card-settings/logo           evaluation.settings.update
 *   GET    /api/v1/exams/:id/report-cards?sectionId=&branchId=   evaluation.marks.view (one PDF)
 *   GET    /api/v1/exams/:id/report-cards/:studentId   evaluation.marks.view (at the student's branch)
 *
 * Report cards, part 2 (ADR-0043):
 *   POST   /api/v1/report-card-settings/preview        evaluation.settings.update (sample PDF)
 *   GET    /api/v1/report-card-settings/branches       evaluation.settings.update (at the branch)
 *   GET    /api/v1/report-card-settings/branches/:branchId/:image   signature | stamp
 *   PUT    /api/v1/report-card-settings/branches/:branchId/:image   (PNG / JPG, 5 MB)
 *   DELETE /api/v1/report-card-settings/branches/:branchId/:image
 *   GET    /api/v1/exams/:id/consolidated-report-cards?sectionId=&branchId=&from=&to=
 *   GET    /api/v1/exams/:id/consolidated-report-cards/:studentId?from=&to=   evaluation.marks.view
 *   GET    /api/v1/exams/:id/remarks?sectionId=        evaluation.marks.view
 *   PUT    /api/v1/exams/:id/remarks                   evaluation.marks.enter
 *
 *   GET    /api/v1/exams/:id/overview                  evaluation.marks.view
 *   GET    /api/v1/exam-overview?academicYearId=       evaluation.marks.view (a year's exams)
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { Readable } from 'node:stream';
import { MAX_FILE_BYTES, type StoredFileInfo, type Upload } from '@app/common/clients/files.client';
import type { CurrentUser as CurrentUserType } from '@app/common/current-user';
import { RequirePermission } from '@app/common/decorators/access.decorators';
import { CurrentUser, OrganizationId } from '@app/common/decorators/current-user.decorator';
import {
  ConsolidatedCardsQuery,
  CreateExamDto,
  CreateExamTypeDto,
  CreateGradingSchemeDto,
  PeriodQuery,
  ReportCardPreviewDto,
  ReportCardSettingsDto,
  ReportCardsQuery,
  UpdateGradingSchemeDto,
  YearOverviewQuery,
  ExamsQuery,
  OptionalSectionQuery,
  SaveMarksDto,
  SaveRemarksDto,
  SectionQuery,
  SubjectOptionsQuery,
  UpdateExamDto,
  UpdateExamTypeDto,
  UploadMarksDto,
} from './dto/evaluation.dto';
import { BranchImagesService, type BranchImage } from './branch-images.service';
import { ExamTypesService } from './exam-types.service';
import { ExamsService } from './exams.service';
import { GradingSchemesService } from './grading-schemes.service';
import { MarksService } from './marks.service';
import { OverviewService } from './overview.service';
import { RemarksService } from './remarks.service';
import { ReportCardPreviewService } from './report-card-preview.service';
import { ReportCardsService } from './report-cards.service';

/** Sends a PDF made in memory as a download. */
export function sendPdf(res: Response, pdf: Buffer, fileName: string) {
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Length': String(pdf.length),
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Cache-Control': 'private, no-store',
  });
  return new StreamableFile(pdf);
}

/** Shows a stored image (a logo, a signature) in the browser. */
function sendImage(res: Response, opened: { file: StoredFileInfo; stream: Readable }) {
  res.set({
    'Content-Type': opened.file.mimeType,
    'Content-Length': String(opened.file.sizeBytes),
    'Cache-Control': 'private, no-store',
  });
  return new StreamableFile(opened.stream);
}

/** The last part of the branch image addresses. */
const IMAGES = { signature: 'signature', stamp: 'stamp' } as const;

@ApiTags('Evaluation')
@ApiBearerAuth()
@Controller()
export class EvaluationController {
  constructor(
    private readonly types: ExamTypesService,
    private readonly exams: ExamsService,
    private readonly marks: MarksService,
    private readonly schemes: GradingSchemesService,
    private readonly reportCards: ReportCardsService,
    private readonly overview: OverviewService,
    private readonly images: BranchImagesService,
    private readonly previews: ReportCardPreviewService,
    private readonly remarks: RemarksService,
  ) {}

  // --- exam types ----------------------------------------------------------------------------------

  @Get('exam-types')
  @RequirePermission('evaluation.exam.view')
  listTypes(@OrganizationId() organizationId: string, @CurrentUser() user: CurrentUserType) {
    return this.types.list(organizationId, user);
  }

  @Post('exam-types')
  @RequirePermission('evaluation.settings.update')
  createType(
    @OrganizationId() organizationId: string,
    @Body() body: CreateExamTypeDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.types.create(organizationId, body, user);
  }

  @Patch('exam-types/:id')
  @RequirePermission('evaluation.settings.update')
  updateType(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateExamTypeDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.types.update(organizationId, id, body, user);
  }

  @Delete('exam-types/:id')
  @RequirePermission('evaluation.settings.update')
  deleteType(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.types.delete(organizationId, id, user);
  }

  // --- exams ---------------------------------------------------------------------------------------

  @Get('exams')
  @RequirePermission('evaluation.exam.view')
  listExams(
    @OrganizationId() organizationId: string,
    @Query() query: ExamsQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.exams.list(organizationId, query, user);
  }

  /** The subjects of the chosen part of the structure, for the New exam form. */
  @Get('exams/subject-options')
  @RequirePermission('evaluation.exam.create')
  subjectOptions(
    @OrganizationId() organizationId: string,
    @Query() query: SubjectOptionsQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.exams.subjectOptions(organizationId, query, user);
  }

  @Post('exams')
  @RequirePermission('evaluation.exam.create')
  createExam(
    @OrganizationId() organizationId: string,
    @Body() body: CreateExamDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.exams.create(organizationId, body, user);
  }

  @Get('exams/:id')
  @RequirePermission('evaluation.exam.view')
  getExam(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.exams.get(organizationId, id, user);
  }

  @Patch('exams/:id')
  @RequirePermission('evaluation.exam.update')
  updateExam(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateExamDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.exams.update(organizationId, id, body, user);
  }

  @Delete('exams/:id')
  @RequirePermission('evaluation.exam.delete')
  deleteExam(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.exams.delete(organizationId, id, user);
  }

  @Post('exams/:id/lock')
  @RequirePermission('evaluation.exam.update')
  @HttpCode(200)
  lock(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.exams.setStatus(organizationId, id, 'LOCKED', user);
  }

  @Post('exams/:id/unlock')
  @RequirePermission('evaluation.exam.update')
  @HttpCode(200)
  unlock(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.exams.setStatus(organizationId, id, 'OPEN', user);
  }

  // --- marks ---------------------------------------------------------------------------------------

  @Get('exams/:id/marks')
  @RequirePermission('evaluation.marks.view')
  grid(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: SectionQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.marks.grid(organizationId, id, query.sectionId, user);
  }

  @Put('exams/:id/marks')
  @RequirePermission('evaluation.marks.enter')
  saveMarks(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveMarksDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.marks.save(organizationId, id, body, user);
  }

  @Post('exams/:id/marks/upload')
  @RequirePermission('evaluation.marks.import')
  @HttpCode(200)
  upload(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UploadMarksDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.marks.upload(organizationId, id, body, user);
  }

  @Get('exams/:id/results')
  @RequirePermission('evaluation.marks.view')
  results(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: OptionalSectionQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.marks.results(organizationId, id, query.sectionId, user);
  }

  @Get('exams/:id/uploads')
  @RequirePermission('evaluation.marks.view')
  uploads(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.marks.listUploads(organizationId, id, user);
  }

  @Get('marks-uploads/:id')
  @RequirePermission('evaluation.marks.view')
  getUpload(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.marks.getUpload(organizationId, id, user);
  }

  // --- part 2: grading schemes (ADR-0037) ------------------------------------------------------------

  @Get('grading-schemes')
  @RequirePermission('evaluation.exam.view')
  listSchemes(@OrganizationId() organizationId: string, @CurrentUser() user: CurrentUserType) {
    return this.schemes.list(organizationId, user);
  }

  @Post('grading-schemes')
  @RequirePermission('evaluation.settings.update')
  createScheme(
    @OrganizationId() organizationId: string,
    @Body() body: CreateGradingSchemeDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.schemes.create(organizationId, body, user);
  }

  @Patch('grading-schemes/:id')
  @RequirePermission('evaluation.settings.update')
  updateScheme(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateGradingSchemeDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.schemes.update(organizationId, id, body, user);
  }

  @Delete('grading-schemes/:id')
  @RequirePermission('evaluation.settings.update')
  deleteScheme(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.schemes.delete(organizationId, id, user);
  }

  // --- part 2: report cards ------------------------------------------------------------------------

  @Get('report-card-settings')
  @RequirePermission('evaluation.exam.view')
  getReportCardSettings(
    @OrganizationId() organizationId: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.reportCards.getSettings(organizationId, user);
  }

  @Put('report-card-settings')
  @RequirePermission('evaluation.settings.update')
  updateReportCardSettings(
    @OrganizationId() organizationId: string,
    @Body() body: ReportCardSettingsDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.reportCards.updateSettings(organizationId, body, user);
  }

  @Get('report-card-settings/logo')
  @RequirePermission('evaluation.exam.view')
  async getLogo(
    @OrganizationId() organizationId: string,
    @CurrentUser() user: CurrentUserType,
    @Res({ passthrough: true }) res: Response,
  ) {
    return sendImage(res, await this.reportCards.logo(organizationId, user));
  }

  @Put('report-card-settings/logo')
  @RequirePermission('evaluation.settings.update')
  @ApiConsumes('multipart/form-data')
  // Kept in memory (at most 5 MB, one file); the Files service checks and stores it.
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  setLogo(
    @OrganizationId() organizationId: string,
    @UploadedFile() file: Upload | undefined,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.reportCards.setLogo(organizationId, file, user);
  }

  @Delete('report-card-settings/logo')
  @RequirePermission('evaluation.settings.update')
  removeLogo(@OrganizationId() organizationId: string, @CurrentUser() user: CurrentUserType) {
    return this.reportCards.removeLogo(organizationId, user);
  }

  /** A sample card with the settings as typed; nothing is saved (ADR-0043). */
  @Post('report-card-settings/preview')
  @RequirePermission('evaluation.settings.update')
  @HttpCode(200)
  @ApiProduces('application/pdf')
  async previewReportCard(
    @OrganizationId() organizationId: string,
    @Body() body: ReportCardPreviewDto,
    @CurrentUser() user: CurrentUserType,
    @Res({ passthrough: true }) res: Response,
  ) {
    return sendPdf(res, await this.previews.preview(organizationId, body, user), 'preview.pdf');
  }

  /** The branches the user looks after, and whether each has a signature and a stamp. */
  @Get('report-card-settings/branches')
  @RequirePermission('evaluation.settings.update')
  listBranchImages(@OrganizationId() organizationId: string, @CurrentUser() user: CurrentUserType) {
    return this.images.list(organizationId, user);
  }

  @Get('report-card-settings/branches/:branchId/:image')
  @RequirePermission('evaluation.settings.update')
  async getBranchImage(
    @OrganizationId() organizationId: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Param('image', new ParseEnumPipe(IMAGES)) image: BranchImage,
    @CurrentUser() user: CurrentUserType,
    @Res({ passthrough: true }) res: Response,
  ) {
    return sendImage(res, await this.images.open(organizationId, branchId, image, user));
  }

  @Put('report-card-settings/branches/:branchId/:image')
  @RequirePermission('evaluation.settings.update')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  setBranchImage(
    @OrganizationId() organizationId: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Param('image', new ParseEnumPipe(IMAGES)) image: BranchImage,
    @UploadedFile() file: Upload | undefined,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.images.set(organizationId, branchId, image, file, user);
  }

  @Delete('report-card-settings/branches/:branchId/:image')
  @RequirePermission('evaluation.settings.update')
  removeBranchImage(
    @OrganizationId() organizationId: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Param('image', new ParseEnumPipe(IMAGES)) image: BranchImage,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.images.remove(organizationId, branchId, image, user);
  }

  /** Report cards in one PDF: a section, a branch, or every section the user may see. */
  @Get('exams/:id/report-cards')
  @RequirePermission('evaluation.marks.view')
  @ApiProduces('application/pdf')
  async bulkReportCards(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ReportCardsQuery,
    @CurrentUser() user: CurrentUserType,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { pdf, fileName } = await this.reportCards.bulk(organizationId, id, query, user);
    return sendPdf(res, pdf, fileName);
  }

  @Get('exams/:id/report-cards/:studentId')
  @RequirePermission('evaluation.marks.view')
  @ApiProduces('application/pdf')
  async reportCard(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @CurrentUser() user: CurrentUserType,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { pdf, fileName } = await this.reportCards.one(organizationId, id, studentId, user);
    return sendPdf(res, pdf, fileName);
  }

  /** Consolidated report cards in one PDF (ADR-0043); a period leaves out exams outside it. */
  @Get('exams/:id/consolidated-report-cards')
  @RequirePermission('evaluation.marks.view')
  @ApiProduces('application/pdf')
  async bulkConsolidatedCards(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ConsolidatedCardsQuery,
    @CurrentUser() user: CurrentUserType,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cards = await this.reportCards.bulkConsolidated(organizationId, id, query, user);
    return sendPdf(res, cards.pdf, cards.fileName);
  }

  @Get('exams/:id/consolidated-report-cards/:studentId')
  @RequirePermission('evaluation.marks.view')
  @ApiProduces('application/pdf')
  async consolidatedCard(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Query() query: PeriodQuery,
    @CurrentUser() user: CurrentUserType,
    @Res({ passthrough: true }) res: Response,
  ) {
    const card = await this.reportCards.oneConsolidated(organizationId, id, studentId, query, user);
    return sendPdf(res, card.pdf, card.fileName);
  }

  // --- the class teacher's remarks (ADR-0043) --------------------------------------------------------

  @Get('exams/:id/remarks')
  @RequirePermission('evaluation.marks.view')
  listRemarks(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: SectionQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.remarks.list(organizationId, id, query.sectionId, user);
  }

  @Put('exams/:id/remarks')
  @RequirePermission('evaluation.marks.enter')
  saveRemarks(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveRemarksDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.remarks.save(organizationId, id, body, user);
  }

  // --- part 2: overviews -----------------------------------------------------------------------------

  @Get('exams/:id/overview')
  @RequirePermission('evaluation.marks.view')
  examOverview(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.overview.exam(organizationId, id, user);
  }

  @Get('exam-overview')
  @RequirePermission('evaluation.marks.view')
  yearOverview(
    @OrganizationId() organizationId: string,
    @Query() query: YearOverviewQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.overview.year(organizationId, query, user);
  }
}
