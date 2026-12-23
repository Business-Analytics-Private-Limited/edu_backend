/**
 * DRAWS PROGRESS REPORTS AS A PDF (ADR-0042) with pdfkit: A4 portrait, each student starting on a
 * new page and running over as many as needed. It only draws; the data comes ready from
 * ProgressReportsService.
 *
 * Per student: the organization and logo; the student's details; for each exam type a table of
 * its exams with the class average and the five best totals on the right; public exam results;
 * attendance per month; signatures (with the branch's signature and stamp) and the footer note.
 * In the organization's brand color with its watermark (pdf-branding.ts, ADR-0043).
 */
import PDFDocument from 'pdfkit';
import {
  brand,
  colorsOf,
  drawFoot,
  FOOT_ABOVE,
  FOOT_BELOW,
  type DrawImage,
  type PdfFoot,
  type PdfLook,
} from './pdf-branding';
import type { ProgressReport } from './progress-reports.service';

export interface ProgressReportPage extends PdfLook, PdfFoot {
  report: ProgressReport;
  headerLine: string | null;
}

const LEFT = 36;
const BOTTOM = 40;
const ROW = 15;
/** With more subjects than this, their rank columns are left out so the table fits the page. */
const MAX_SUBJECTS_WITH_RANKS = 4;

type Doc = PDFKit.PDFDocument;
type Colors = ReturnType<typeof colorsOf>;
type Column = { label: string; w: number; align?: 'left' | 'right'; shade?: boolean };

export function progressReportsPdf(pages: ProgressReportPage[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: false });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.info.Title = 'Progress report';
    if (pages.length === 0) {
      doc.addPage();
      doc.fontSize(12).text('No students to show.', LEFT, 40);
    } else {
      const draw = brand(doc, pages[0]);
      for (const page of pages) drawReport(doc, draw, page);
    }
    doc.end();
  });
}

function drawReport(doc: Doc, draw: DrawImage, page: ProgressReportPage) {
  const { report } = page;
  const colors = colorsOf(page.primaryColor);
  doc.addPage();
  const width = doc.page.width - LEFT * 2;
  let y = drawHeader(doc, draw, page, width);

  if (report.examTypes.length === 0) {
    doc.font('Helvetica').fontSize(10).fillColor('#000');
    doc.text('No exam marks in this period.', LEFT, y);
    y += 24;
  } else {
    doc.font('Helvetica').fontSize(7).fillColor('#555');
    doc.text(
      'Rk = rank in that subject | T.Rk = rank by total | M.M = maximum marks | CPI = Cumulative Performance Index: average % of the exams of this type so far | C.Avg = class average (total marks)',
      LEFT,
      y,
      { width },
    );
    y = doc.y + 8;
  }
  for (const type of report.examTypes) y = drawExamType(doc, type, colors, y, width);
  y = drawPublicExams(doc, report.publicExams, colors, y, width);
  if (report.attendance) y = drawAttendance(doc, report.attendance, colors, y, width);
  const foot = room(doc, y, FOOT_ABOVE + FOOT_BELOW) + FOOT_ABOVE;
  drawFoot(doc, draw, page, foot, LEFT, width);
}

function drawHeader(
  doc: Doc,
  draw: DrawImage,
  { report, headerLine, logo, primaryColor }: ProgressReportPage,
  width: number,
) {
  const colors = colorsOf(primaryColor);
  draw(logo, LEFT, 30, [56, 56]);
  const middle = { width: width - 130, align: 'center' as const };
  doc.font('Helvetica-Bold').fontSize(15).fillColor('#000');
  doc.text(report.organizationName, LEFT + 65, 32, middle);
  doc.font('Helvetica').fontSize(8).fillColor('#444');
  if (headerLine) doc.text(headerLine, LEFT + 65, doc.y + 1, middle);
  const { from, to } = report.period;
  const period =
    from || to ? ` (${from ? shortDate(from) : 'start'} to ${to ? shortDate(to) : 'today'})` : '';
  let y = Math.max(92, doc.y + 6);
  doc.rect(LEFT, y, width, 20).fill(colors.bar);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(colors.onBar);
  doc.text(`Progress report${period}`, LEFT, y + 5.5, { width, align: 'center' });
  y += 28;

  const s = report.student;
  const fields: [string, string][] = [
    ['Student', s.fullName],
    ['Admission no', s.admissionNo],
    ['Parent', s.parentName ?? ''],
    ['Section', s.rollNo ? `${s.section} (roll no ${s.rollNo})` : s.section],
    ['Branch', s.branch],
    ['Academic year', s.academicYear],
  ];
  const third = width / 3;
  for (let i = 0; i < fields.length; i += 3) {
    let bottom = y;
    fields.slice(i, i + 3).forEach(([label, value], n) => {
      const x = LEFT + n * third;
      doc.font('Helvetica').fontSize(7).fillColor('#555').text(label, x, y);
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#000');
      doc.text(value || '-', x, y + 9, { width: third - 8 });
      bottom = Math.max(bottom, doc.y);
    });
    y = bottom + 6;
  }
  return y + 2;
}

function drawExamType(
  doc: Doc,
  t: ProgressReport['examTypes'][number],
  colors: Colors,
  y: number,
  width: number,
) {
  const withRanks = t.subjects.length <= MAX_SUBJECTS_WITH_RANKS;
  const columns: Column[] = [
    { label: 'No', w: 2, align: 'left' },
    { label: 'Date', w: 4.6, align: 'left' },
    ...t.subjects.flatMap((s) => [
      { label: s.code.slice(0, 6), w: 3 },
      ...(withRanks ? [{ label: 'Rk', w: 2.4 }] : []),
    ]),
    { label: 'Total', w: 3.2 },
    { label: 'M.M', w: 2.8 },
    { label: '%', w: 3.2 },
    { label: 'T.Rk', w: 2.6 },
    { label: 'CPI', w: 3 },
    // The class: average total, then the five best totals.
    { label: 'C.Avg', w: 3.2, shade: true },
    ...[1, 2, 3, 4, 5].map((n) => ({ label: `Top ${n}`, w: 3, shade: true })),
  ];
  const rows = t.exams.map((e, i) => [
    String(i + 1),
    shortDate(e.date),
    ...t.subjects.flatMap((s) => {
      const cell = e.marks[s.subjectId];
      const mark = !cell
        ? '-'
        : cell.status === 'ABSENT'
          ? 'AB'
          : cell.status === 'EXEMPT'
            ? 'EX'
            : fmt(cell.marks);
      return [mark, ...(withRanks ? [fmt(e.subjectRanks[s.subjectId])] : [])];
    }),
    fmt(e.total),
    fmt(e.maxTotal),
    fmt(e.percentage),
    fmt(e.rank),
    e.cpi === null ? '-' : e.cpi.toFixed(1),
    e.classFigures.averageTotal === null ? '-' : e.classFigures.averageTotal.toFixed(1),
    ...[0, 1, 2, 3, 4].map((n) => fmt(e.classFigures.topFive[n])),
  ]);
  return drawTable(doc, t.type.name, columns, rows, colors, y, width);
}

function drawPublicExams(
  doc: Doc,
  { results, overall }: ProgressReport['publicExams'],
  colors: Colors,
  start: number,
  width: number,
) {
  let y = start;
  for (const r of results) {
    const columns: Column[] = [
      ...r.marks.map((m) => ({ label: m.code, w: 3 })),
      { label: 'Total', w: 3 },
      { label: 'M.M', w: 3 },
      { label: '%', w: 3 },
      { label: 'Grade', w: 3 },
      { label: 'Rank', w: 3.4 },
      { label: 'Cat. rank', w: 3.8 },
      { label: 'Result', w: 5, align: 'left' },
    ];
    const row = [
      ...r.marks.map((m) => (m.marks === null ? 'AB' : fmt(m.marks))),
      fmt(r.total),
      fmt(r.maxTotal),
      fmt(r.percentage),
      r.grade ?? '-',
      fmt(r.rank),
      fmt(r.categoryRank),
      r.result ?? '-',
    ];
    const numbers = [
      r.hallTicket && `Hall ticket ${r.hallTicket}`,
      r.applicationNo && `Application ${r.applicationNo}`,
      r.category,
      r.examMode,
      r.note,
    ].filter(Boolean);
    const title = `Public exam: ${r.type.name}${numbers.length ? ` (${numbers.join(', ')})` : ''}`;
    y = drawTable(doc, title, columns, [row], colors, y, width);
  }
  if (overall) {
    y = room(doc, y, 20);
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#000');
    doc.text(
      `Overall percentage (1st year + 2nd year): ${overall.percentage.toFixed(2)} %  (${fmt(overall.total)} / ${fmt(overall.maxTotal)})`,
      LEFT,
      y,
    );
    y += 22;
  }
  return y;
}

function drawAttendance(
  doc: Doc,
  a: NonNullable<ProgressReport['attendance']>,
  colors: Colors,
  y: number,
  width: number,
) {
  const columns: Column[] = [
    { label: 'Month', w: 4, align: 'left' },
    { label: 'Days marked', w: 4 },
    { label: 'Present', w: 4 },
    { label: 'Absent', w: 4 },
    { label: 'Came late', w: 4 },
  ];
  const rows = a.months.map((m) => [
    new Date(`${m.month}-01`).toLocaleDateString('en-GB', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }),
    fmt(m.marked),
    fmt(m.present),
    fmt(m.absent),
    fmt(m.late),
  ]);
  rows.push(['Total', fmt(a.marked), fmt(a.present), fmt(a.absent), fmt(a.late)]);
  const title = `Attendance${a.percentage === null ? '' : `: ${a.percentage} %`}`;
  return drawTable(doc, title, columns, rows, colors, y, width * 0.7);
}

/** A titled table; the heading row is repeated on a new page. Returns where the next part starts. */
function drawTable(
  doc: Doc,
  title: string,
  columns: Column[],
  rows: string[][],
  colors: Colors,
  start: number,
  width: number,
) {
  const unit = width / columns.reduce((n, c) => n + c.w, 0);
  const drawRow = (values: string[], y: number, bold: boolean) => {
    let x = LEFT;
    values.forEach((value, i) => {
      const w = columns[i].w * unit;
      if (bold || columns[i].shade) {
        doc.rect(x, y, w, ROW).fill(bold ? colors.bar : colors.light);
      }
      doc.rect(x, y, w, ROW).lineWidth(0.4).strokeColor('#bbb').stroke();
      doc
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(7)
        .fillColor(bold ? colors.onBar : '#000');
      doc.text(value, x + 2, y + 4.5, {
        width: w - 4,
        height: 8,
        align: columns[i].align ?? 'right',
        lineBreak: false,
        ellipsis: true,
      });
      x += w;
    });
  };
  const heading = columns.map((c) => c.label);

  // The title, the heading and the first row stay together.
  let y = room(doc, start, 14 + ROW * 2);
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#000');
  doc.text(title, LEFT, y, { width: doc.page.width - LEFT * 2, height: 12, ellipsis: true });
  y += 14;
  drawRow(heading, y, true);
  y += ROW;
  for (const row of rows) {
    const next = room(doc, y, ROW);
    if (next !== y) {
      y = next;
      drawRow(heading, y, true);
      y += ROW;
    }
    drawRow(row, y, false);
    y += ROW;
  }
  return y + 12;
}

/** `y`, or the top of a new page when `height` no longer fits on this one. */
function room(doc: Doc, y: number, height: number) {
  if (y + height <= doc.page.height - BOTTOM) return y;
  doc.addPage();
  return 36;
}

/** 78 -> "78", 78.456 -> "78.46", nothing -> "-". */
const fmt = (n: number | null | undefined) =>
  n === null || n === undefined ? '-' : String(Math.round(n * 100) / 100);
/** 2026-07-05 -> "05 Jul 26". */
const shortDate = (day: string) =>
  new Date(day).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });
