/**
 * THE LIVE PREVIEW of the report card settings (ADR-0043): draws a sample student's card with the
 * settings as typed, saving nothing. The logo, signature and stamp are the saved ones. The marks
 * are made up here, so the preview works before the first exam and never shows a real student.
 */
import { AcademicClient } from '@app/common/clients/academic.client';
import { TenantClient } from '@app/common/clients/tenant.client';
import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan } from '@app/common/scope';
import { PrismaService } from '../../prisma/prisma.service';
import { BranchImagesService } from './branch-images.service';
import { ReportCardPreviewDto } from './dto/evaluation.dto';
import { progressReportsPdf } from './progress-report-pdf';
import { reportCardsPdf, type ReportCardData } from './report-card-pdf';
import { ReportCardsService } from './report-cards.service';
import { assertReport } from './report-types';
import { SAMPLE_ATTENDANCE, sampleCard, sampleProgressReport } from './sample-reports';

const REPORT = {
  REPORT_CARD: 'reportCard',
  CONSOLIDATED: 'consolidated',
  PROGRESS: 'progressReport',
} as const;

@Injectable()
export class ReportCardPreviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantClient,
    private readonly academic: AcademicClient,
    private readonly reportCards: ReportCardsService,
    private readonly images: BranchImagesService,
  ) {}

  async preview(organizationId: string, dto: ReportCardPreviewDto, actor: CurrentUser) {
    const card = dto.card ?? 'REPORT_CARD';
    // With a branch: enough to have the permission there (its signature is shown).
    assertCan(actor, 'evaluation.settings.update', dto.branchId ? { branchId: dto.branchId } : {});
    const [organization, branch] = await Promise.all([
      this.tenant.organization(organizationId),
      dto.branchId ? this.academic.branch(organizationId, dto.branchId) : null,
    ]);
    assertReport(organization.type, REPORT[card]);
    const { settings, logo, images } = await this.prisma.forOrganization(
      organizationId,
      async (db) => ({
        ...(await this.reportCards.look(db, organizationId)),
        images: await this.images.read(db, organizationId, dto.branchId ? [dto.branchId] : []),
      }),
    );
    // What is typed wins over what is saved; an emptied text is none.
    const typed = (text: string | undefined, saved: string | null) =>
      text === undefined ? saved : text.trim() || null;
    const look = {
      headerLine: typed(dto.headerLine, settings.headerLine),
      footerNote: typed(dto.footerNote, settings.footerNote),
      primaryColor: typed(dto.primaryColor, settings.primaryColor),
      watermark: dto.watermark ?? settings.watermark,
      signatureLabels: dto.signatureLabels ?? settings.signatureLabels,
      logo,
      signature: images.get(dto.branchId ?? '')?.signature ?? null,
      stamp: images.get(dto.branchId ?? '')?.stamp ?? null,
    };
    const names = { organizationName: organization.name, branchName: branch?.name ?? '' };
    if (card === 'PROGRESS') {
      return progressReportsPdf([{ report: sampleProgressReport(names), ...look }]);
    }
    const data: ReportCardData = {
      ...sampleCard(organization.type, card === 'CONSOLIDATED'),
      ...names,
      ...look,
      title: dto.title?.trim() || settings.title,
      attendance: organization.enabledModules.includes('attendance') ? SAMPLE_ATTENDANCE : null,
    };
    return reportCardsPdf([data]);
  }
}
