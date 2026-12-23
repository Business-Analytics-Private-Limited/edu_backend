import { InternalEvaluationController } from './internal-evaluation.controller';
import { Module } from '@nestjs/common';
import { EvaluationController } from './evaluation.controller';
import { BranchImagesService } from './branch-images.service';
import { ExamTypesService } from './exam-types.service';
import { ExamsService } from './exams.service';
import { GradingSchemesService } from './grading-schemes.service';
import { MarksService } from './marks.service';
import { OverviewService } from './overview.service';
import { ProgressReportsController } from './progress-reports.controller';
import { ProgressReportsService } from './progress-reports.service';
import { PublicExamsController } from './public-exams.controller';
import { PublicExamsService } from './public-exams.service';
import { RemarksService } from './remarks.service';
import { ReportCardPreviewService } from './report-card-preview.service';
import { ReportCardsService } from './report-cards.service';

/**
 * The Evaluation module (ADR-0035): exam types, exams with subjects, marks entry and CSV upload,
 * results; part 2 (ADR-0037): grading schemes, report cards,
 * overviews; branding, remarks, internal and consolidated exams (ADR-0043); public exams and progress reports for +2 colleges (ADR-0042). Its tables keep other modules' records as plain ids, so it can become its own service.
 */
@Module({
  controllers: [
    EvaluationController,
    PublicExamsController,
    ProgressReportsController,
    InternalEvaluationController,
  ],
  providers: [
    ExamTypesService,
    ExamsService,
    MarksService,
    GradingSchemesService,
    ReportCardsService,
    OverviewService,
    PublicExamsService,
    ProgressReportsService,
    BranchImagesService,
    ReportCardPreviewService,
    RemarksService,
  ],
  // The portal shows results and report cards to parents and students (ADR-0037).
  exports: [ReportCardsService],
})
export class EvaluationModule {}
