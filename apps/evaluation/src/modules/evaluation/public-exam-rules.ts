/**
 * PUBLIC EXAM RULES (ADR-0042): reading a result sheet's headings and values, the overall
 * percentage of the two board years, and the usual +2 public exams to start with. No database
 * here, so every rule is easy to test.
 */
import type { PublicExamStage } from '@eduplatform/prisma-evaluation';
import { squash } from './marks.service';

export interface Paper {
  id: string;
  code: string;
  name: string;
  maxMarks: number;
}

/** The columns of a result sheet that are not papers, and the headings people use for them. */
const FIELD_HEADINGS = {
  admissionNo: ['admissionno', 'admissionnumber', 'admno', 'studentid'],
  hallTicket: ['hallticket', 'hallticketno', 'hallticketnumber', 'htno', 'hallticketnum'],
  applicationNo: ['applicationno', 'applicationnumber', 'applicationnum', 'appno'],
  total: ['total', 'totalmarks', 'totalscore', 'marksobtained'],
  maxTotal: ['outof', 'mm', 'maxmarks', 'maximummarks'],
  percentage: ['percentage', 'percent', 'per', 'percentile'],
  grade: ['grade'],
  result: ['result'],
  rank: ['rank', 'rankcml', 'cmlrank', 'rankstate', 'staterank', 'totalrank', 'allindiarank'],
  categoryRank: ['categoryrank', 'rankcatg', 'rankcategory', 'ranklocal', 'localrank'],
  category: ['category', 'reservation', 'categoryreservation'],
  examMode: ['mode', 'modeofexam', 'exammode'],
  note: ['note', 'notes', 'remark', 'remarks'],
} as const;
export type SheetField = keyof typeof FIELD_HEADINGS;

/** What a heading means: a field, a paper (by code or name, also "Physics Marks"), or nothing. */
export function readHeading(
  heading: string,
  papers: Paper[],
): { field: SheetField } | { paper: Paper } | null {
  if (heading.trim() === '%') return { field: 'percentage' };
  const h = squash(heading);
  const paper = papers.find((p) =>
    [squash(p.code), squash(p.name)].some((name) => name === h || `${name}marks` === h),
  );
  if (paper) return { paper };
  for (const [field, names] of Object.entries(FIELD_HEADINGS)) {
    if ((names as readonly string[]).includes(h)) return { field: field as SheetField };
  }
  return null;
}

/** Empty for a blank cell, "-" and what Excel leaves for a failed lookup (#N/A). */
export function cellText(value: unknown): string {
  const text = String(value ?? '').trim();
  return ['', '-', '#N/A', 'N/A', 'NA', '#VALUE!', '#REF!'].includes(text.toUpperCase())
    ? ''
    : text;
}

/** A number of a sheet, or null when empty. Throws a short reason when it isn't one. */
export function readNumber(value: unknown, label: string, max: number, min = 0): number | null {
  const text = cellText(value).replace(/%$/, '').trim();
  if (text === '') return null;
  if (!/^-?\d+(\.\d+)?$/.test(text)) throw new Error(`${label} "${text}" is not a number`);
  const n = Number(text);
  if (n > max) throw new Error(`${label} ${n} is above ${max}`);
  if (n < min) throw new Error(`${label} ${n} is below ${min}`);
  return n;
}

/** A paper's cell: undefined = nothing written, null = absent (AB or A), otherwise the marks. */
export function readPaperMark(
  value: unknown,
  paper: Paper,
  stage: PublicExamStage,
): number | null | undefined {
  const text = cellText(value).toUpperCase();
  if (text === '') return undefined;
  if (['AB', 'A', 'ABSENT'].includes(text)) return null;
  // Entrance exams take marks off for wrong answers; board exams don't.
  const min = stage === 'ENTRANCE' ? -paper.maxMarks : 0;
  return round2(readNumber(text, paper.name, paper.maxMarks, min)!);
}

/**
 * Total, maximum and percentage. What the sheet says wins (it is the official memo, and a JEE
 * percentage is a percentile). Otherwise: the sum of the papers written, over their maximums, so
 * MPC and BiPC students can share one exam with different papers.
 */
export function totalsOf(
  marks: { paper: Paper; marks: number | null }[],
  sheet: { total: number | null; maxTotal: number | null; percentage: number | null },
) {
  const sum = (values: number[]) => round2(values.reduce((a, b) => a + b, 0));
  const total = sheet.total ?? (marks.length ? sum(marks.map((m) => m.marks ?? 0)) : null);
  const maxTotal =
    sheet.maxTotal ?? (marks.length ? sum(marks.map((m) => m.paper.maxMarks)) : null);
  const percentage =
    sheet.percentage ?? (total !== null && maxTotal ? round2((total / maxTotal) * 100) : null);
  return { total, maxTotal, percentage };
}

/**
 * The overall percentage of the two board years: (1st year + 2nd year) / their maximums. The
 * betterment total replaces the first attempt only when it is higher, as the board does (a sheet
 * with only the papers written again has a lower total and changes nothing).
 * null until both years are there.
 */
export function overallOf(
  results: { stage: PublicExamStage; total: number | null; maxTotal: number | null }[],
) {
  const best = (stages: PublicExamStage[]) =>
    results
      .filter((r) => stages.includes(r.stage) && r.total !== null && r.maxTotal)
      .sort((a, b) => b.total! - a.total!)[0];
  const first = best(['FIRST_YEAR', 'FIRST_YEAR_BETTERMENT']);
  const second = best(['SECOND_YEAR']);
  if (!first || !second) return null;
  const total = round2(first.total! + second.total!);
  const maxTotal = round2(first.maxTotal! + second.maxTotal!);
  return { total, maxTotal, percentage: round2((total / maxTotal) * 100) };
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The public exams of a +2 college to start with. Maximums follow the long-standing 1000-mark
 * scheme (1st year 470 / 440, 2nd year 530 / 560); boards change them, so they can be edited.
 */
type PaperList = [code: string, name: string, maxMarks: number][];
const LANGUAGES: PaperList = [
  ['SAN', 'Sanskrit', 100],
  ['ENG', 'English', 100],
];
const FIRST_YEAR_PAPERS: PaperList = [
  ...LANGUAGES,
  ['M1A', 'Maths 1A', 75],
  ['M1B', 'Maths 1B', 75],
  ['BOT', 'Botany', 60],
  ['ZOO', 'Zoology', 60],
  ['PHY', 'Physics', 60],
  ['CHE', 'Chemistry', 60],
];
export const USUAL_PUBLIC_EXAMS: {
  code: string;
  name: string;
  stage: PublicExamStage;
  papers: PaperList;
}[] = [
  { code: 'JR-IPE', name: 'Jr Inter IPE', stage: 'FIRST_YEAR', papers: FIRST_YEAR_PAPERS },
  {
    code: 'JR-BETTERMENT',
    name: 'Jr Inter Betterment',
    stage: 'FIRST_YEAR_BETTERMENT',
    papers: FIRST_YEAR_PAPERS,
  },
  {
    code: 'SR-IPE',
    name: 'Sr Inter IPE',
    stage: 'SECOND_YEAR',
    papers: [
      ...LANGUAGES,
      ['M2A', 'Maths 2A', 75],
      ['M2B', 'Maths 2B', 75],
      ['BOT', 'Botany', 60],
      ['ZOO', 'Zoology', 60],
      ['PHY', 'Physics', 60],
      ['CHE', 'Chemistry', 60],
      ['PHY-P', 'Physics practical', 30],
      ['CHE-P', 'Chemistry practical', 30],
      ['BOT-P', 'Botany practical', 30],
      ['ZOO-P', 'Zoology practical', 30],
    ],
  },
  {
    code: 'JEE-MAIN',
    name: 'JEE Main',
    stage: 'ENTRANCE',
    papers: [
      ['MAT', 'Maths', 100],
      ['PHY', 'Physics', 100],
      ['CHE', 'Chemistry', 100],
    ],
  },
  {
    code: 'JEE-ADV',
    name: 'JEE Advanced',
    stage: 'ENTRANCE',
    papers: [
      ['MAT', 'Maths', 120],
      ['PHY', 'Physics', 120],
      ['CHE', 'Chemistry', 120],
    ],
  },
  {
    code: 'EAMCET',
    name: 'EAMCET',
    stage: 'ENTRANCE',
    papers: [
      ['MAT', 'Maths', 80],
      ['BOT', 'Botany', 40],
      ['ZOO', 'Zoology', 40],
      ['PHY', 'Physics', 40],
      ['CHE', 'Chemistry', 40],
    ],
  },
  {
    code: 'NEET',
    name: 'NEET',
    stage: 'ENTRANCE',
    papers: [
      ['BOT', 'Botany', 180],
      ['ZOO', 'Zoology', 180],
      ['PHY', 'Physics', 180],
      ['CHE', 'Chemistry', 180],
    ],
  },
];
