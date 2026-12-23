/**
 * MADE-UP REPORTS for the live preview of the report card settings (report-card-preview.service.ts):
 * a sample student with the kind of exam and subjects each type of organization has.
 */
import type { OrganizationType } from '@app/common/organization-types';
import type { MonthlyAttendance } from './monthly-attendance';
import type { ProgressReport } from './progress-reports.service';
import type { ReportCardData } from './report-card-pdf';

/** What the preview adds itself: names, texts, colors, images and attendance. */
type SampleCard = Omit<
  ReportCardData,
  | 'organizationName'
  | 'branchName'
  | 'title'
  | 'headerLine'
  | 'footerNote'
  | 'signatureLabels'
  | 'primaryColor'
  | 'watermark'
  | 'logo'
  | 'signature'
  | 'stamp'
  | 'attendance'
>;

const KINDS: Record<
  OrganizationType,
  { section: string; exam: string; type: string; subjects: string[]; internal: boolean }
> = {
  SCHOOL: {
    section: 'Class 8 › A',
    exam: 'Annual exam',
    type: 'Summative',
    subjects: ['Telugu', 'Hindi', 'English', 'Mathematics', 'Science', 'Social studies'],
    internal: false,
  },
  INTERMEDIATE: {
    section: 'Senior (2nd Year) › MPC › Regular › A',
    exam: 'Pre-final exam',
    type: 'IPE pattern',
    subjects: ['English', 'Sanskrit', 'Mathematics A', 'Mathematics B', 'Physics', 'Chemistry'],
    internal: false,
  },
  DEGREE: {
    section: 'B.Com › 1st Year › A',
    exam: 'Semester end exam',
    type: 'External',
    subjects: ['English', 'Financial accounting', 'Business economics', 'Statistics'],
    internal: true,
  },
  ENGINEERING: {
    section: 'B.Tech › CSE › 2nd Year › A',
    exam: 'Semester end exam',
    type: 'External',
    subjects: ['Data structures', 'Discrete mathematics', 'Digital electronics', 'Java'],
    internal: true,
  },
};

const PERCENTAGES = [82, 74, 88, 91, 79, 85];
const round = (n: number) => Math.round(n * 100) / 100;

/** A sample student's card: one exam, or consolidated with three exams. */
export function sampleCard(type: OrganizationType, consolidated: boolean): SampleCard {
  const kind = KINDS[type];
  const exams = consolidated
    ? [
        { name: 'Unit test', weight: 20 },
        { name: 'Half-yearly', weight: 30 },
        { name: 'Annual', weight: 50 },
      ]
    : null;
  const subjects = kind.subjects.map((name, i) => {
    const marks = PERCENTAGES[i];
    const internal = Math.round(marks * 0.3);
    return {
      name,
      maxMarks: 100,
      passMarks: 35,
      marks: String(marks),
      grade: marks >= 80 ? 'A' : 'B',
      failed: false,
      split: kind.internal
        ? { internal: String(internal), external: String(marks - internal) }
        : null,
      // The same percentage in each exam, so the weighted total is right.
      inExams: exams ? [`${round(marks / 4)}/25`, `${round(marks / 2)}/50`, `${marks}/100`] : [],
    };
  });
  const total = subjects.reduce((n, s) => n + Number(s.marks), 0);
  return {
    exam: {
      name: kind.exam,
      type: kind.type,
      year: '2026-27',
      dates: '2027-03-01 to 2027-03-10',
    },
    student: {
      fullName: 'Sample Student',
      admissionNo: 'SAMPLE-001',
      rollNo: '12',
      section: kind.section,
    },
    exams,
    subjects,
    total,
    maxTotal: subjects.length * 100,
    percentage: round(total / subjects.length),
    result: 'PASS',
    grade: 'A',
    gradeRemark: 'Very good',
    gpa: null,
    sectionRank: 4,
    examRank: 11,
    gradeKey: 'A+ 90%+ · A 80%+ · B 60%+ · C 35%+ · D 0%+',
    remark: 'A regular and attentive student. More practice in writing will help.',
  };
}

const MONTHS = [
  { month: '2026-06', marked: 22, present: 21, absent: 1, late: 0 },
  { month: '2026-07', marked: 25, present: 24, absent: 1, late: 2 },
  { month: '2026-08', marked: 23, present: 23, absent: 0, late: 1 },
  { month: '2026-09', marked: 24, present: 22, absent: 2, late: 0 },
];

export const SAMPLE_ATTENDANCE: MonthlyAttendance = {
  months: MONTHS,
  marked: 94,
  present: 90,
  absent: 4,
  late: 3,
  percentage: 95.74,
};

/** A sample progress report: three exams of one type. */
export function sampleProgressReport(names: {
  organizationName: string;
  branchName: string;
}): ProgressReport {
  const papers = [
    { subjectId: 'maths', code: 'MAT', name: 'Mathematics' },
    { subjectId: 'physics', code: 'PHY', name: 'Physics' },
    { subjectId: 'chemistry', code: 'CHE', name: 'Chemistry' },
  ];
  const marks = [
    { date: '2026-07-05', of: [72, 64, 70], rank: 9 },
    { date: '2026-08-09', of: [78, 69, 75], rank: 7 },
    { date: '2026-09-13', of: [84, 73, 80], rank: 4 },
  ];
  let sum = 0;
  const exams = marks.map((m, i) => {
    const total = m.of.reduce((a, b) => a + b, 0);
    const percentage = round(total / 3);
    sum += percentage;
    return {
      id: `sample-${i}`,
      name: `Weekly test ${i + 1}`,
      date: m.date,
      marks: Object.fromEntries(
        papers.map((p, n) => [p.subjectId, { status: 'PRESENT' as const, marks: m.of[n] }]),
      ),
      subjectRanks: Object.fromEntries(papers.map((p) => [p.subjectId, m.rank])),
      total,
      maxTotal: 300,
      percentage,
      result: 'COMPLETE' as const,
      rank: m.rank,
      attended: true,
      cpi: round(sum / (i + 1)),
      classFigures: { students: 40, averageTotal: 172.5, topFive: [262, 258, 251, 246, 240] },
    };
  });
  return {
    organizationName: names.organizationName,
    student: {
      id: 'sample',
      fullName: 'Sample Student',
      admissionNo: 'SAMPLE-001',
      section: KINDS.INTERMEDIATE.section,
      academicYear: '2026-27',
      rollNo: '12',
      branch: names.branchName,
      branchId: '',
      parentName: 'Sample Parent',
    },
    period: { from: null, to: null },
    examTypes: [
      {
        type: { id: 'sample', name: 'Weekly test', code: 'WT' },
        subjects: papers,
        exams,
        cpi: exams[2].cpi,
        averageRank: 6.67,
      },
    ],
    publicExams: { results: [], overall: null },
    attendance: SAMPLE_ATTENDANCE,
  };
}
