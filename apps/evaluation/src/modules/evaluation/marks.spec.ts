/**
 * Unit tests for the pure helpers of the marks service: reading one CSV value, a student's
 * result, and ranks with ties. Fast, no database (the e2e tests cover the endpoints).
 */
import { rank, readMark, resultOf, subjectOfHeading } from './marks.service';
import type { ExamSubjectInfo } from './exams.service';

const subject = (code: string, maxMarks: number, passMarks: number | null): ExamSubjectInfo => ({
  examSubjectId: `es-${code}`,
  subjectId: code,
  code,
  name: code,
  maxMarks,
  passMarks,
  examDate: null,
  portion: null,
  chapters: [],
});
const MAT = subject('MAT', 100, 35);
const PHY = subject('PHY', 50, 18);

describe('readMark', () => {
  it('reads numbers, AB, EX and blanks', () => {
    expect(readMark('78', MAT)).toEqual({ status: 'PRESENT', marks: 78 });
    expect(readMark(' 39.5 ', MAT)).toEqual({ status: 'PRESENT', marks: 39.5 });
    expect(readMark('ab', MAT)).toEqual({ status: 'ABSENT', marks: null });
    expect(readMark('A', MAT)).toEqual({ status: 'ABSENT', marks: null });
    expect(readMark('Ex', MAT)).toEqual({ status: 'EXEMPT', marks: null });
    expect(readMark('', MAT)).toBeNull();
    expect(readMark('-', MAT)).toBeNull();
    expect(readMark(undefined, MAT)).toBeNull();
  });

  it('reads a number sent as a number', () => {
    expect(readMark(45 as unknown as string, PHY)).toEqual({ status: 'PRESENT', marks: 45 });
  });

  it('refuses what is not a mark, too many decimals, negatives and marks above the maximum', () => {
    expect(() => readMark('x', MAT)).toThrow('MAT "x" is not a mark');
    expect(() => readMark('10.555', MAT)).toThrow(/not a mark/);
    expect(() => readMark('-5', MAT)).toThrow(
      'MAT -5 is below zero (this exam has no negative marks)',
    );
    expect(() => readMark('--5', MAT)).toThrow(/not a mark/);
    expect(() => readMark('51', PHY)).toThrow('PHY 51 is above the maximum of 50');
  });
});

describe('resultOf', () => {
  const cells = (entries: [string, 'PRESENT' | 'ABSENT' | 'EXEMPT', number | null][]) =>
    new Map(entries.map(([id, status, marks]) => [id, { status, marks }]));

  it('passes with every subject at or above the pass marks', () => {
    expect(
      resultOf(
        [MAT, PHY],
        cells([
          ['MAT', 'PRESENT', 35],
          ['PHY', 'PRESENT', 40],
        ]),
      ),
    ).toEqual({ total: 75, maxTotal: 150, percentage: 50, result: 'PASS', complete: true });
  });

  it('fails when absent or below the pass marks in a subject', () => {
    expect(
      resultOf(
        [MAT, PHY],
        cells([
          ['MAT', 'PRESENT', 90],
          ['PHY', 'ABSENT', null],
        ]),
      ).result,
    ).toBe('FAIL');
    expect(
      resultOf(
        [MAT, PHY],
        cells([
          ['MAT', 'PRESENT', 34.99],
          ['PHY', 'PRESENT', 50],
        ]),
      ).result,
    ).toBe('FAIL');
  });

  it('leaves exempt subjects out of the totals', () => {
    expect(
      resultOf(
        [MAT, PHY],
        cells([
          ['MAT', 'PRESENT', 80],
          ['PHY', 'EXEMPT', null],
        ]),
      ),
    ).toMatchObject({
      total: 80,
      maxTotal: 100,
      percentage: 80,
      result: 'PASS',
    });
  });

  it('is incomplete with a subject missing, unless something already failed', () => {
    expect(resultOf([MAT, PHY], cells([['MAT', 'PRESENT', 80]]))).toMatchObject({
      result: 'INCOMPLETE',
      complete: false,
    });
    expect(resultOf([MAT, PHY], cells([['MAT', 'PRESENT', 10]])).result).toBe('FAIL');
  });
});

// Intermediate (+2) exams, ADR-0041: negative marks, no pass marks, old sheet headings.
const MAINS_PHY = subject('PHY', 100, null);
const MAINS_CHE = subject('CHE', 100, null);

describe('readMark with negative marks', () => {
  it('reads a mark below zero, down to minus the maximum', () => {
    expect(readMark('-4', MAINS_PHY, true)).toEqual({ status: 'PRESENT', marks: -4 });
    expect(readMark('-100', MAINS_PHY, true)).toEqual({ status: 'PRESENT', marks: -100 });
    expect(() => readMark('-101', MAINS_PHY, true)).toThrow(
      'PHY -101 is below the lowest possible mark of -100',
    );
  });
});

describe('resultOf without pass marks', () => {
  const cells = (entries: [string, 'PRESENT' | 'ABSENT' | 'EXEMPT', number | null][]) =>
    new Map(entries.map(([id, status, marks]) => [id, { status, marks }]));

  it('is COMPLETE (never PASS or FAIL) and counts negative marks in the total', () => {
    expect(
      resultOf(
        [MAINS_PHY, MAINS_CHE],
        cells([
          ['PHY', 'PRESENT', -8],
          ['CHE', 'ABSENT', null],
        ]),
      ),
    ).toEqual({ total: -8, maxTotal: 200, percentage: -4, result: 'COMPLETE', complete: true });
  });

  it('still fails a subject that has pass marks', () => {
    expect(
      resultOf(
        [MAINS_PHY, MAT],
        cells([
          ['PHY', 'PRESENT', 0],
          ['MAT', 'PRESENT', 20],
        ]),
      ).result,
    ).toBe('FAIL');
  });
});

describe('subjectOfHeading', () => {
  const physics = { ...MAINS_PHY, name: 'Physics' };
  const mathsB = { ...subject('MB', 75, 27), name: 'Maths B' };
  it('reads a subject by code or name, also with "Marks" after it', () => {
    expect(subjectOfHeading('PHY', [physics])).toBe(physics);
    expect(subjectOfHeading('Physics Marks', [physics])).toBe(physics);
    expect(subjectOfHeading('mathsB', [physics, mathsB])).toBe(mathsB);
  });
  it('skips the "out of" and "rank" columns of a subject, and knows nothing else', () => {
    expect(subjectOfHeading('Physics Out Of', [physics])).toBeNull();
    expect(subjectOfHeading('physics_rank', [physics])).toBeNull();
    expect(subjectOfHeading('Biology', [physics])).toBeUndefined();
  });
});

describe('rank', () => {
  it('gives equal totals the same rank and skips the next (1, 2, 2, 4)', () => {
    const ranks = rank([
      { studentId: 'a', total: 90 },
      { studentId: 'b', total: 80 },
      { studentId: 'c', total: 80 },
      { studentId: 'd', total: 70 },
    ]);
    expect([...ranks.entries()].sort()).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 2],
      ['d', 4],
    ]);
  });
});
