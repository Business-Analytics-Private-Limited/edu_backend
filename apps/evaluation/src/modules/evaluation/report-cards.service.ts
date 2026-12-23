/**
 * REPORT CARDS (ADR-0037, ADR-0043): the organization's report card settings (title, header line,
 * signatures, footer, logo, brand color, watermark) and the cards themselves as PDF: one student,
 * or in bulk for a section, a branch, or every section the user may see. A card is about one exam
 * (with its internal exams added), or consolidated: several exams with weights (consolidated.ts).
 * It also carries the class teacher's remark, the attendance per month from the start of the year
 * to the end of the exam, and the branch's signature and stamp.
 *
 * Who may do what:
 *   - settings: read by anyone who may see exams; changed with "evaluation.settings.update"
 *     for the whole organization;
 *   - a card: "evaluation.marks.view" at the student's branch (staff), or a parent / student
 *     linked to the student, only for a LOCKED exam (portal, see PortalService);
 *   - bulk: only the sections at branches where the user has "evaluation.marks.view".
 *
 * Cards show what the results screen shows (computeResults), so ranks and grades always agree.
 */
import { AttendanceClient } from '@app/common/clients/attendance.client';
import { StudentsClient } from '@app/common/clients/students.client';
import { AcademicClient } from '@app/common/clients/academic.client';
import { TenantClient } from '@app/common/clients/tenant.client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, can, canSomewhere } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '@app/common/audit/audit.service';
import { assertPngOrJpg, FilesClient, type Upload } from '@app/common/clients/files.client';
import { BranchImagesService } from './branch-images.service';
import { consolidatedResults } from './consolidated';
import {
  ConsolidatedCardsQuery,
  PeriodQuery,
  ReportCardSettingsDto,
  ReportCardsQuery,
} from './dto/evaluation.dto';
import { examContext } from './exams.service';
import { computeResults, isFailed, type Cell, type ExamContext } from './marks.service';
import { attendanceOf } from './monthly-attendance';
import { reportCardsPdf, type ReportCardData } from './report-card-pdf';
import { assertReport, REPORTS } from './report-types';

const WHOLE_ORGANIZATION = {};
const DEFAULTS = {
  title: 'Progress report',
  headerLine: null as string | null,
  footerNote: null as string | null,
  signatureLabels: ['Class teacher', 'Principal', 'Parent'],
  logoFileId: null as string | null,
  primaryColor: null as string | null,
  watermark: true,
};
const iso = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class ReportCardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly files: FilesClient,
    private readonly tenant: TenantClient,
    private readonly academic: AcademicClient,
    private readonly students: StudentsClient,
    private readonly attendance: AttendanceClient,
    private readonly images: BranchImagesService,
  ) {}

  // --- settings ------------------------------------------------------------------------------------

  /** The settings, and which reports this type of organization uses (report-types.ts). */
  async getSettings(organizationId: string, actor: CurrentUser) {
    if (!canSomewhere(actor, 'evaluation.exam.view')) throw new NotFoundException('Not found');
    const organization = await this.tenant.organization(organizationId);
    const settings = await this.prisma.forOrganization(organizationId, (db) =>
      this.getSettingsIn(db, organizationId),
    );
    return { ...settings, reports: REPORTS[organization.type] };
  }

  updateSettings(organizationId: string, dto: ReportCardSettingsDto, actor: CurrentUser) {
    assertCan(actor, 'evaluation.settings.update', WHOLE_ORGANIZATION);
    return this.prisma.forOrganization(organizationId, async (db) => {
      const data = {
        title: dto.title?.trim(),
        headerLine: dto.headerLine === undefined ? undefined : dto.headerLine.trim() || null,
        footerNote: dto.footerNote === undefined ? undefined : dto.footerNote.trim() || null,
        signatureLabels: dto.signatureLabels?.map((l) => l.trim()),
        primaryColor:
          dto.primaryColor === undefined ? undefined : dto.primaryColor.toLowerCase() || null,
        watermark: dto.watermark,
      };
      await db.reportCardSettings.upsert({
        where: { organizationId },
        create: { organizationId, ...DEFAULTS, ...stripUndefined(data) },
        update: data,
      });
      await this.audit.log(db, actor, {
        action: 'update',
        entity: 'report_card_settings',
        entityId: organizationId,
        details: { ...dto },
      });
      return this.getSettingsIn(db, organizationId);
    });
  }

  /** Sets the logo: a PNG or JPG, at most 5 MB. The old logo's file is removed. */
  async setLogo(organizationId: string, upload: Upload | undefined, actor: CurrentUser) {
    assertCan(actor, 'evaluation.settings.update', WHOLE_ORGANIZATION);
    assertPngOrJpg(upload, 'The logo');
    const file = await this.files.save(organizationId, upload, actor);
    let oldFileId: string | null = null;
    try {
      await this.prisma.forOrganization(organizationId, async (db) => {
        const current = await db.reportCardSettings.findUnique({ where: { organizationId } });
        oldFileId = current?.logoFileId ?? null;
        await db.reportCardSettings.upsert({
          where: { organizationId },
          create: { organizationId, ...DEFAULTS, logoFileId: file.id },
          update: { logoFileId: file.id },
        });
        await this.audit.log(db, actor, {
          action: 'set logo',
          entity: 'report_card_settings',
          entityId: organizationId,
          details: { file: file.originalName },
        });
      });
    } catch (error) {
      await this.files.remove([file.id], actor); // the new file isn't used after all
      throw error;
    }
    // The old logo's file, once the database change is saved.
    if (oldFileId) await this.files.remove([oldFileId], actor);
    return { hasLogo: true };
  }

  async removeLogo(organizationId: string, actor: CurrentUser) {
    assertCan(actor, 'evaluation.settings.update', WHOLE_ORGANIZATION);
    const oldFileId = await this.prisma.forOrganization(organizationId, async (db) => {
      const current = await db.reportCardSettings.findUnique({ where: { organizationId } });
      if (!current?.logoFileId) return null;
      await db.reportCardSettings.update({ where: { organizationId }, data: { logoFileId: null } });
      await this.audit.log(db, actor, {
        action: 'remove logo',
        entity: 'report_card_settings',
        entityId: organizationId,
        details: {},
      });
      return current.logoFileId;
    });
    if (oldFileId) await this.files.remove([oldFileId], actor);
    return { hasLogo: false };
  }

  /** The logo, to show on the settings screen. */
  async logo(organizationId: string, actor: CurrentUser) {
    if (!canSomewhere(actor, 'evaluation.exam.view')) throw new NotFoundException('No logo');
    const s = await this.prisma.forOrganization(organizationId, (db) =>
      this.settingsOf(db, organizationId),
    );
    if (!s.logoFileId) throw new NotFoundException('No logo');
    return this.files.open(s.logoFileId, actor);
  }

  // --- cards ---------------------------------------------------------------------------------------

  /** One student's card of an exam (staff). */
  one(organizationId: string, examId: string, studentId: string, actor: CurrentUser) {
    return this.oneCard(organizationId, examId, studentId, actor, null);
  }

  /** One student's consolidated card (staff); a period leaves out the exams outside it. */
  oneConsolidated(
    organizationId: string,
    examId: string,
    studentId: string,
    period: PeriodQuery,
    actor: CurrentUser,
  ) {
    return this.oneCard(organizationId, examId, studentId, actor, period);
  }

  /** Many cards in one PDF: a section, a branch, or every section the user may see. */
  bulk(organizationId: string, examId: string, query: ReportCardsQuery, actor: CurrentUser) {
    return this.manyCards(organizationId, examId, query, actor, null);
  }

  bulkConsolidated(
    organizationId: string,
    examId: string,
    query: ConsolidatedCardsQuery,
    actor: CurrentUser,
  ) {
    return this.manyCards(organizationId, examId, query, actor, query);
  }

  /**
   * A card for the portal: the caller has already checked that the login is linked to the
   * student. Only LOCKED exams (results are final) are shown to parents and students.
   */
  forPortal(organizationId: string, examId: string, studentId: string, consolidated = false) {
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        const ctx = await portalContext(db, this.tenant, this.academic, organizationId, examId);
        const wanted = (p: { studentId: string }) => p.studentId === studentId;
        const cards = await this.cardsOf(db, organizationId, ctx, wanted, consolidated ? {} : null);
        if (cards.length === 0) throw new NotFoundException('Exam not found');
        return {
          pdf: await reportCardsPdf([cards[0].data]),
          fileName: fileName(ctx, cards[0].data),
        };
      },
      { timeoutMs: 60_000 },
    );
  }

  /** `period` null = the card of one exam; otherwise the consolidated card. */
  private oneCard(
    organizationId: string,
    examId: string,
    studentId: string,
    actor: CurrentUser,
    period: PeriodQuery | null,
  ) {
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        const ctx = await examContext(
          db,
          this.tenant,
          this.academic,
          organizationId,
          examId,
          actor,
        );
        const wanted = (p: { studentId: string }) => p.studentId === studentId;
        const cards = await this.cardsOf(db, organizationId, ctx, wanted, period);
        if (cards.length === 0) throw new NotFoundException('That student is not in this exam');
        assertCan(actor, 'evaluation.marks.view', { branchId: cards[0].branchId });
        return {
          pdf: await reportCardsPdf([cards[0].data]),
          fileName: fileName(ctx, cards[0].data),
        };
      },
      { timeoutMs: 60_000 },
    );
  }

  private manyCards(
    organizationId: string,
    examId: string,
    query: ReportCardsQuery,
    actor: CurrentUser,
    period: PeriodQuery | null,
  ) {
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        const ctx = await examContext(
          db,
          this.tenant,
          this.academic,
          organizationId,
          examId,
          actor,
        );
        if (query.sectionId && !ctx.sections.some((s) => s.id === query.sectionId)) {
          throw new BadRequestException('That section is not part of this exam');
        }
        const allowed = (branchId: string) => can(actor, 'evaluation.marks.view', { branchId });
        if (query.sectionId) {
          assertCan(actor, 'evaluation.marks.view', {
            branchId: ctx.sections.find((s) => s.id === query.sectionId)!.branchId,
          });
        }
        if (query.branchId) assertCan(actor, 'evaluation.marks.view', { branchId: query.branchId });
        const cards = await this.cardsOf(
          db,
          organizationId,
          ctx,
          (p) =>
            allowed(p.branchId) &&
            (!query.sectionId || p.classId === query.sectionId) &&
            (!query.branchId || p.branchId === query.branchId),
          period,
        );
        await this.audit.log(db, actor, {
          action: period ? 'print consolidated report cards' : 'print report cards',
          entity: 'exam',
          entityId: examId,
          branchId: query.branchId ?? ctx.exam.branchId,
          details: { exam: ctx.exam.name, cards: cards.length, sectionId: query.sectionId },
        });
        const label = query.sectionId
          ? ctx.sections.find((s) => s.id === query.sectionId)!.label
          : 'all';
        return {
          pdf: await reportCardsPdf(cards.map((c) => c.data)),
          fileName: safe(
            `${ctx.exam.name} ${label} ${period ? 'consolidated ' : ''}report cards.pdf`,
          ),
          count: cards.length,
        };
      },
      { timeoutMs: 300_000 },
    );
  }

  /** The portal's list: the student's LOCKED exams, newest first, with the overall result. */
  portalExams(organizationId: string, studentId: string) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const marked = await db.examMark.findMany({
        where: { studentId, exam: { status: 'LOCKED' } },
        distinct: ['examId'],
        select: { examId: true },
      });
      const list = [];
      for (const { examId } of marked) {
        const result = await this.portalResultIn(db, organizationId, examId, studentId);
        // The list shows the overall result only; the subjects are on the exam's own page.
        if (result) list.push({ ...result, subjects: undefined });
      }
      return list.sort((a, b) => b.exam.startsOn.localeCompare(a.exam.startsOn));
    });
  }

  /** The portal's view of one exam: the student's marks per subject and the overall result. */
  portalResult(organizationId: string, examId: string, studentId: string) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const result = await this.portalResultIn(db, organizationId, examId, studentId);
      if (!result) throw new NotFoundException('Exam not found');
      return result;
    });
  }

  private async portalResultIn(db: Db, organizationId: string, examId: string, studentId: string) {
    const exam = await db.exam.findFirst({
      where: { id: examId, organizationId, status: 'LOCKED' },
    });
    if (!exam) return null;
    const ctx = await portalContext(db, this.tenant, this.academic, organizationId, examId);
    const { subjects, rows, sectionRank } = await computeResults(db, this.students, ctx);
    const r = rows.find((row) => row.studentId === studentId);
    if (!r) return null;
    return {
      exam: {
        id: ctx.exam.id,
        name: ctx.exam.name,
        examType: ctx.exam.examType.name,
        startsOn: iso(ctx.exam.startsOn),
        endsOn: iso(ctx.exam.endsOn),
        /** There is a consolidated report card too (ADR-0043). */
        consolidated: ctx.ownWeight !== null,
      },
      section: sectionLabel(ctx, r.classId),
      subjects: subjects
        .filter((s) => r.subjectIds.includes(s.subjectId))
        .map((s) => {
          const cell = r.cells.get(s.subjectId);
          return {
            code: s.code,
            name: s.name,
            maxMarks: s.maxMarks,
            passMarks: s.passMarks,
            status: cell?.status ?? null,
            marks: cell?.marks ?? null,
            failed: isFailed(cell, s.passMarks),
            grade: (r.subjectGrades as Record<string, string>)[s.subjectId] ?? null,
          };
        }),
      total: r.total,
      maxTotal: r.maxTotal,
      percentage: r.percentage,
      result: r.result,
      grade: r.grade,
      gpa: r.gpa,
      sectionRank: sectionRank.get(r.studentId) ?? null,
    };
  }

  // --- helpers -------------------------------------------------------------------------------------

  /** The cards' data for the wanted students; `period` as in oneCard(). */
  private async cardsOf(
    db: Db,
    organizationId: string,
    ctx: ExamContext,
    wanted: (p: { studentId: string; classId: string; branchId: string }) => boolean,
    period: PeriodQuery | null,
  ) {
    assertReport(ctx.organization.type, period ? 'consolidated' : 'reportCard');
    const { subjects, rows, examRank, sectionRank, exams } = period
      ? await this.consolidated(db, ctx, period)
      : await this.oneExam(db, ctx);
    const chosen = rows
      .filter(wanted)
      .sort(
        (a, b) =>
          sectionLabel(ctx, a.classId).localeCompare(sectionLabel(ctx, b.classId)) ||
          (a.rollNo ?? '~').localeCompare(b.rollNo ?? '~', undefined, { numeric: true }) ||
          a.fullName.localeCompare(b.fullName),
      );
    if (chosen.length === 0) return [];
    const [{ settings, logo }, branches, year, images, remarks] = await Promise.all([
      this.look(db, organizationId),
      this.academic.branches(organizationId),
      this.academic.academicYear(organizationId, ctx.exam.academicYearId),
      this.images.read(db, organizationId, [...new Set(chosen.map((r) => r.branchId))]),
      db.examRemark.findMany({
        where: { examId: ctx.exam.id, studentId: { in: chosen.map((r) => r.studentId) } },
      }),
    ]);
    const branchName = new Map(branches.map((b) => [b.id, b.name]));
    const remarkOf = new Map(remarks.map((r) => [r.studentId, r.remark]));
    const attendance =
      year && ctx.organization.enabledModules.includes('attendance')
        ? await attendanceOf(
            this.attendance,
            organizationId,
            chosen.map((r) => r.studentId),
            iso(year.startsOn),
            iso(ctx.exam.endsOn),
          )
        : null;
    const gradeKey = ctx.scheme
      ? ctx.scheme.bands.map((b) => `${b.grade} ${b.minPercentage}%+`).join(' · ')
      : null;
    return chosen.map((r) => {
      const data: ReportCardData = {
        organizationName: ctx.organization.name,
        branchName: branchName.get(r.branchId) ?? '',
        title: settings.title,
        headerLine: settings.headerLine,
        footerNote: settings.footerNote,
        signatureLabels: settings.signatureLabels,
        primaryColor: settings.primaryColor,
        watermark: settings.watermark,
        logo,
        signature: images.get(r.branchId)?.signature ?? null,
        stamp: images.get(r.branchId)?.stamp ?? null,
        exam: {
          name: ctx.exam.name,
          type: ctx.exam.examType.name,
          year: year?.name ?? '',
          dates: `${iso(ctx.exam.startsOn)} to ${iso(ctx.exam.endsOn)}`,
        },
        student: {
          fullName: r.fullName,
          admissionNo: r.admissionNo,
          rollNo: r.rollNo,
          section: sectionLabel(ctx, r.classId),
        },
        exams: exams?.map((e) => ({ name: e.name, weight: e.weight })) ?? null,
        subjects: subjects
          .filter((s) => r.subjectIds.includes(s.subjectId))
          .map((s) => {
            const cell = r.cells.get(s.subjectId);
            const split = r.split?.get(s.subjectId);
            return {
              name: s.name,
              maxMarks: s.maxMarks,
              passMarks: s.passMarks,
              marks: words(cell),
              grade: (r.subjectGrades as Record<string, string>)[s.subjectId] ?? null,
              failed: isFailed(cell, s.passMarks),
              split: split
                ? { internal: words(split.internal), external: words(split.external) }
                : null,
              inExams: (exams ?? []).map((e) => {
                const paper = e.subjects.get(s.subjectId);
                const mark = words(r.byExam?.get(e.id)?.get(s.subjectId));
                if (!paper) return '-';
                return /^-?\d/.test(mark) ? `${mark}/${paper.maxMarks}` : mark || '-';
              }),
            };
          }),
        total: r.total,
        maxTotal: r.maxTotal,
        percentage: r.percentage,
        result: r.result,
        grade: r.grade,
        gradeRemark: r.gradeRemark,
        gpa: r.gpa,
        sectionRank: sectionRank.get(r.studentId) ?? null,
        examRank: examRank.get(r.studentId) ?? null,
        gradeKey,
        attendance: attendance?.get(r.studentId) ?? null,
        remark: remarkOf.get(r.studentId) ?? null,
      };
      return { branchId: r.branchId, data };
    });
  }

  /** The results of one exam, in the shape cardsOf() reads. */
  private async oneExam(db: Db, ctx: ExamContext) {
    const { split, rows, ...results } = await computeResults(db, this.students, ctx);
    return {
      ...results,
      exams: null,
      rows: rows.map((r) => ({ ...r, split: split.get(r.studentId), byExam: undefined })),
    };
  }

  /** The consolidated results, in the same shape. */
  private async consolidated(db: Db, ctx: ExamContext, period: PeriodQuery) {
    const clients = { students: this.students, tenant: this.tenant, academic: this.academic };
    const { rows, ...results } = await consolidatedResults(db, clients, ctx, period);
    return { ...results, rows: rows.map((r) => ({ ...r, split: undefined })) };
  }

  /** How the organization's cards look, with the logo's bytes (also for progress reports). */
  async look(db: Db, organizationId: string) {
    const settings = await this.settingsOf(db, organizationId);
    const logo = settings.logoFileId ? await this.readLogo(settings.logoFileId) : null;
    return { settings, logo };
  }

  private async readLogo(fileId: string): Promise<Buffer | null> {
    try {
      // As this service: the id comes from the organization's own settings.
      return await this.files.read(fileId, null);
    } catch {
      return null; // a missing logo file must not stop the cards
    }
  }

  private async settingsOf(db: Db, organizationId: string) {
    const row = await db.reportCardSettings.findUnique({ where: { organizationId } });
    return row
      ? {
          title: row.title,
          headerLine: row.headerLine,
          footerNote: row.footerNote,
          signatureLabels: row.signatureLabels,
          logoFileId: row.logoFileId,
          primaryColor: row.primaryColor,
          watermark: row.watermark,
        }
      : { ...DEFAULTS };
  }

  private async getSettingsIn(db: Db, organizationId: string) {
    const { logoFileId, ...rest } = await this.settingsOf(db, organizationId);
    return { ...rest, hasLogo: logoFileId !== null };
  }
}

/**
 * The exam for the portal: no staff permission applies (the portal service checked the link to
 * the student), and only a LOCKED exam is shown.
 */
export async function portalContext(
  db: Db,
  tenant: TenantClient,
  academic: AcademicClient,
  organizationId: string,
  examId: string,
) {
  const exam = await db.exam.findFirst({ where: { id: examId, organizationId, status: 'LOCKED' } });
  if (!exam) throw new NotFoundException('Exam not found');
  return examContext(db, tenant, academic, organizationId, examId, null);
}

const sectionLabel = (ctx: ExamContext, classId: string) =>
  ctx.sections.find((s) => s.id === classId)?.label ?? ctx.tree.label(classId);
/** A mark as printed: "78", "AB", "EX", or "" while it is missing. */
const words = (cell: Cell | undefined) =>
  !cell
    ? ''
    : cell.status === 'ABSENT'
      ? 'AB'
      : cell.status === 'EXEMPT'
        ? 'EX'
        : String(cell.marks);
const safe = (name: string) => name.replace(/[^\w.\- ()]/g, '_').slice(0, 150);
const fileName = (ctx: ExamContext, card: ReportCardData) =>
  safe(`${ctx.exam.name} ${card.student.admissionNo} report card.pdf`);
const stripUndefined = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
