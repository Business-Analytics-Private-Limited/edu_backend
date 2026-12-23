/**
 * DRAWS REPORT CARDS AS A PDF (ADR-0037, ADR-0043), A4, each student on a new page, with pdfkit.
 *
 * It only draws: the data comes ready from ReportCardsService (who may see what is checked
 * there). Layout, top to bottom: logo and the organization's name, the header line, the title
 * and exam; the student's details; the subjects table; the totals (total, percentage, grade, GPA,
 * result, ranks); the grade key; attendance per month; the class teacher's remark; signature
 * lines with the principal's signature and stamp; the footer note.
 *
 * The subjects table has one of three shapes:
 *   one exam               maximum, pass, marks, grade
 *   with internal exams    internal, external, then the total (`split`)
 *   consolidated           a column per exam with its weight, then the mark out of 100 (`exams`)
 */
import PDFDocument from 'pdfkit';
import type { ExamResult } from './marks.service';
import type { MonthlyAttendance } from './monthly-attendance';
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

export interface ReportCardData extends PdfLook, PdfFoot {
  organizationName: string;
  branchName: string;
  title: string;
  headerLine: string | null;
  exam: { name: string; type: string; year: string; dates: string };
  student: { fullName: string; admissionNo: string; rollNo: string | null; section: string };
  /** The exams of a consolidated card, oldest first; null = the card of one exam. */
  exams: { name: string; weight: number }[] | null;
  subjects: {
    name: string;
    maxMarks: number;
    /** null = no pass mark (ADR-0041). */
    passMarks: number | null;
    /** "78", "AB", "EX" or "" (not entered). */
    marks: string;
    grade: string | null;
    failed: boolean;
    /** The internal and external marks behind `marks`; null = no internal exam. */
    split: { internal: string; external: string } | null;
    /** The marks in each of `exams`, e.g. "18/20". */
    inExams: string[];
  }[];
  total: number;
  maxTotal: number;
  percentage: number | null;
  result: ExamResult;
  grade: string | null;
  gradeRemark: string | null;
  gpa: number | null;
  sectionRank: number | null;
  examRank: number | null;
  gradeKey: string | null;
  attendance: MonthlyAttendance | null;
  /** The class teacher's remark. */
  remark: string | null;
}

const RESULT_WORDS: Record<ExamResult, string> = {
  PASS: 'PASS',
  FAIL: 'FAIL',
  INCOMPLETE: 'Marks incomplete',
  // No pass marks in the exam (ADR-0041): marks and ranks only.
  COMPLETE: 'Marks complete',
};
const RESULT_COLORS: Partial<Record<ExamResult, string>> = { PASS: '#15803d', FAIL: '#b00020' };

const LEFT = 40;
const TOP = 40;

type Doc = PDFKit.PDFDocument;

/** One PDF; every card starts on a new page. The look (color, logo) is the same for all. */
export function reportCardsPdf(cards: ReportCardData[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: false });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.info.Title =
      cards.length === 1 ? `${cards[0].title}: ${cards[0].student.fullName}` : 'Report cards';
    if (cards.length === 0) {
      doc.addPage();
      doc.fontSize(12).text('No students to show.', LEFT, TOP);
    } else {
      const draw = brand(doc, cards[0]);
      for (const card of cards) drawCard(doc, draw, card);
    }
    doc.end();
  });
}

function drawCard(doc: Doc, draw: DrawImage, c: ReportCardData) {
  doc.addPage();
  const width = doc.page.width - LEFT * 2;
  const colors = colorsOf(c.primaryColor);
  let y = drawHeader(doc, draw, c, width);
  y = drawStudent(doc, c, y, width);
  y = drawSubjects(doc, c, y, width);

  // Summary.
  const summary: [string, string, string?][] = [
    ['Total marks', `${fmt(c.total)} / ${fmt(c.maxTotal)}`],
    ['Percentage', c.percentage === null ? '-' : `${c.percentage.toFixed(2)} %`],
    ['Result', RESULT_WORDS[c.result], RESULT_COLORS[c.result]],
  ];
  if (c.grade) summary.push(['Grade', c.gradeRemark ? `${c.grade} (${c.gradeRemark})` : c.grade]);
  if (c.gpa !== null) summary.push(['GPA', c.gpa.toFixed(2)]);
  if (c.sectionRank !== null) summary.push(['Rank in section', String(c.sectionRank)]);
  if (c.examRank !== null) summary.push(['Rank in exam', String(c.examRank)]);
  const rows = Math.ceil(summary.length / 4);
  y = room(doc, y, rows * 30);
  summary.forEach(([label, value, color], i) => {
    const x = LEFT + (i % 4) * (width / 4);
    field(doc, label, value, x, y + Math.floor(i / 4) * 30, width / 4 - 8, color);
  });
  y += rows * 30 + 4;
  if (c.gradeKey) {
    y = room(doc, y, 14);
    doc.font('Helvetica').fontSize(8).fillColor('#555');
    doc.text(`Grades: ${c.gradeKey}`, LEFT, y, { width });
    y = doc.y + 8;
  }
  if (c.attendance) y = drawAttendance(doc, c.attendance, colors, y, width);
  if (c.remark) {
    doc.font('Helvetica').fontSize(10);
    const height = doc.heightOfString(c.remark, { width: width - 16 });
    y = room(doc, y, height + 32);
    y = badge(doc, "Class teacher's remarks", colors, y);
    doc
      .rect(LEFT, y, width, height + 12)
      .lineWidth(0.6)
      .strokeColor(colors.line)
      .stroke();
    doc.font('Helvetica').fontSize(10).fillColor('#000');
    doc.text(c.remark, LEFT + 8, y + 7, { width: width - 16 });
    y += height + 20;
  }

  // Signatures and footer at the foot of the page; on a new page when they no longer fit.
  const foot = doc.page.height - FOOT_BELOW - 30;
  if (y + FOOT_ABOVE > foot) doc.addPage();
  drawFoot(doc, draw, c, foot, LEFT, width);
}

/** Logo on the left, the organization in the middle, the title in a bar of the brand color. */
function drawHeader(doc: Doc, draw: DrawImage, c: ReportCardData, width: number) {
  const colors = colorsOf(c.primaryColor);
  draw(c.logo, LEFT, TOP, [60, 60]);
  const middle = { width: width - 140, align: 'center' as const };
  doc.font('Helvetica-Bold').fontSize(16).fillColor('#000');
  doc.text(c.organizationName, LEFT + 70, TOP + 4, middle);
  doc.font('Helvetica').fontSize(9).fillColor('#444');
  if (c.headerLine) doc.text(c.headerLine, LEFT + 70, doc.y + 2, middle);
  if (c.branchName) doc.text(c.branchName, LEFT + 70, doc.y + 2, middle);
  let y = Math.max(TOP + 68, doc.y + 8);
  doc.rect(LEFT, y, width, 22).fill(colors.bar);
  doc.font('Helvetica-Bold').fontSize(12).fillColor(colors.onBar);
  doc.text(c.title, LEFT, y + 6, { width, align: 'center', height: 14, ellipsis: true });
  y += 28;
  doc.font('Helvetica').fontSize(10).fillColor('#000');
  doc.text(`${c.exam.name} (${c.exam.type}) · ${c.exam.year} · ${c.exam.dates}`, LEFT, y, {
    width,
    align: 'center',
  });
  return doc.y + 10;
}

/** Student details in a frame, two columns. */
function drawStudent(doc: Doc, c: ReportCardData, y: number, width: number) {
  const half = width / 2;
  doc.font('Helvetica-Bold').fontSize(10);
  // A long section name ("Junior › MPC › JEE Mains › A") may take two lines.
  const second = Math.max(12, doc.heightOfString(c.student.section || '-', { width: half - 20 }));
  doc
    .rect(LEFT, y, width, 54 + second)
    .lineWidth(0.6)
    .strokeColor(colorsOf(c.primaryColor).line)
    .stroke();
  field(doc, 'Student', c.student.fullName, LEFT + 8, y + 7, half - 20);
  field(doc, 'Admission number', c.student.admissionNo, LEFT + half, y + 7, half - 20);
  field(doc, 'Class and section', c.student.section, LEFT + 8, y + 38, half - 20);
  field(doc, 'Roll number', c.student.rollNo ?? '', LEFT + half, y + 38, half - 20);
  return y + 54 + second + 12;
}

function drawSubjects(doc: Doc, c: ReportCardData, start: number, width: number) {
  const colors = colorsOf(c.primaryColor);
  const withSplit = c.subjects.some((s) => s.split);
  const columns = [
    { label: 'Subject', w: 4 },
    ...(c.exams ?? []).map((e) => ({ label: e.name, under: `${fmt(e.weight)} %`, w: 1.6 })),
    ...(withSplit
      ? [
          { label: 'Internal', w: 1.4 },
          { label: 'External', w: 1.4 },
        ]
      : []),
    // Short on a consolidated card, where the exams need the room.
    { label: c.exams ? 'Max' : 'Maximum', w: c.exams ? 1.1 : 1.5 },
    { label: 'Pass', w: 1.1 },
    { label: c.exams || withSplit ? 'Total' : 'Marks', w: 1.3 },
    { label: 'Grade', w: 1.2 },
  ];
  const markColumn = columns.length - 2;
  const unit = width / columns.reduce((n, col) => n + col.w, 0);
  // Many subjects or exams: smaller rows, so the card stays on one page.
  const height = c.subjects.length > 10 ? 16 : 20;
  const size = c.exams && c.exams.length > 4 ? 8 : height === 16 ? 9 : 10;

  const cells = (values: string[], y: number, bold: boolean, color: string, failed = false) => {
    let x = LEFT;
    values.forEach((v, i) => {
      const w = columns[i].w * unit;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size);
      doc.fillColor(failed && i === markColumn ? '#b00020' : color);
      doc.text(v, x + 5, y + (height - size) / 2 + 1, {
        width: w - 10,
        height: size,
        align: i === 0 ? 'left' : 'right',
        lineBreak: false,
        ellipsis: true,
      });
      x += w;
    });
  };
  const heading = (y: number) => {
    // A consolidated card: the exam's name on up to two lines, its weight below.
    const under = c.exams ? 14 : 0;
    doc.rect(LEFT, y, width, height + under).fill(colors.bar);
    if (!c.exams) {
      cells(
        columns.map((col) => col.label),
        y,
        true,
        colors.onBar,
      );
      return y + height;
    }
    let x = LEFT;
    columns.forEach((col, i) => {
      const w = col.w * unit;
      const text = 'under' in col ? `${col.label}\n${col.under as string}` : col.label;
      doc.font('Helvetica-Bold').fontSize(8).fillColor(colors.onBar);
      doc.text(text, x + 4, y + 4, {
        width: w - 8,
        height: height + under - 5,
        align: i === 0 ? 'left' : 'right',
        ellipsis: true,
      });
      x += w;
    });
    return y + height + under;
  };

  let y = heading(room(doc, start, height * 3));
  for (const s of c.subjects) {
    const next = room(doc, y, height);
    if (next !== y) y = heading(next);
    cells(
      [
        s.name,
        ...(c.exams ? s.inExams : []),
        ...(withSplit ? [s.split?.internal || '-', s.split?.external || s.marks || '-'] : []),
        fmt(s.maxMarks),
        s.passMarks === null ? '-' : fmt(s.passMarks),
        s.marks || '-',
        s.grade ?? '',
      ],
      y,
      false,
      '#000',
      s.failed,
    );
    y += height;
    doc
      .moveTo(LEFT, y)
      .lineTo(LEFT + width, y)
      .lineWidth(0.5)
      .strokeColor('#ddd')
      .stroke();
  }
  y = room(doc, y, height);
  doc.rect(LEFT, y, width, height).fill(colors.light);
  const between = columns.slice(1, -4).map(() => '');
  cells(['Total', ...between, fmt(c.maxTotal), '', fmt(c.total), c.grade ?? ''], y, true, '#000');
  return y + height + 12;
}

/** Attendance: the months across, days marked / present / absent / late down. */
function drawAttendance(
  doc: Doc,
  a: MonthlyAttendance,
  colors: ReturnType<typeof colorsOf>,
  start: number,
  width: number,
) {
  // At most the last twelve months fit the page; the totals are always over all of them.
  const months = a.months.slice(-12);
  const rows = [
    ['Days marked', ...months.map((m) => fmt(m.marked)), fmt(a.marked)],
    ['Present', ...months.map((m) => fmt(m.present)), fmt(a.present)],
    ['Absent', ...months.map((m) => fmt(m.absent)), fmt(a.absent)],
    ['Came late', ...months.map((m) => fmt(m.late)), fmt(a.late)],
  ];
  let y = room(doc, start, 20 + 15 * 5);
  y = badge(doc, `Attendance${a.percentage === null ? '' : `: ${a.percentage} %`}`, colors, y);
  const first = 80;
  const each = (width - first) / (months.length + 1);
  const row = (values: string[], bold: boolean) => {
    values.forEach((v, i) => {
      const x = i === 0 ? LEFT : LEFT + first + (i - 1) * each;
      doc.font(bold || i === values.length - 1 ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
      doc.fillColor('#000').text(v, x + 5, y + 4, {
        width: (i === 0 ? first : each) - 10,
        height: 8,
        align: i === 0 ? 'left' : 'right',
        lineBreak: false,
      });
    });
    y += 15;
  };
  doc.rect(LEFT, y, width, 15).fill(colors.light);
  row(['', ...months.map((m) => monthName(m.month)), 'Total'], true);
  rows.forEach((values) => row(values, false));
  doc
    .rect(LEFT, y - 75, width, 75)
    .lineWidth(0.6)
    .strokeColor(colors.line)
    .stroke();
  return y + 12;
}

/** A small heading in the brand color. Returns where its content starts. */
function badge(doc: Doc, label: string, colors: ReturnType<typeof colorsOf>, y: number) {
  doc.font('Helvetica-Bold').fontSize(9);
  doc.rect(LEFT, y, doc.widthOfString(label) + 14, 16).fill(colors.bar);
  doc.fillColor(colors.onBar).text(label, LEFT + 7, y + 4.5, { lineBreak: false });
  return y + 16;
}

function field(
  doc: Doc,
  label: string,
  value: string,
  x: number,
  y: number,
  width: number,
  color = '#000',
) {
  doc.font('Helvetica').fontSize(8).fillColor('#555').text(label, x, y, { width });
  doc.font('Helvetica-Bold').fontSize(10).fillColor(color);
  doc.text(value || '-', x, y + 11, { width });
}

/** `y`, or the top of a new page when `height` no longer fits on this one. */
function room(doc: Doc, y: number, height: number) {
  if (y + height <= doc.page.height - TOP) return y;
  doc.addPage();
  return TOP;
}

/** 78 -> "78", 78.456 -> "78.46". */
const fmt = (n: number) => String(Math.round(n * 100) / 100);
/** 2026-07 -> "Jul 26". */
const monthName = (month: string) =>
  new Date(`${month}-01`).toLocaleDateString('en-GB', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });
