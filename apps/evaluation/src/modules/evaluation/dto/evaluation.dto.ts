/**
 * What the Evaluation endpoints accept (ADR-0035). Every field is checked here before a service
 * sees it; the services check what needs the database (does the subject exist, may the user ...).
 */
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const CODE = /^[A-Za-z0-9_-]+$/;
const CODE_MESSAGE = 'code may only contain letters, digits, _ and -';

// --- Exam types ----------------------------------------------------------------------------------

/** One subject of an exam type's pattern (ADR-0041), e.g. Physics, maximum 100, no pass mark. */
export class ExamTypeSubjectDto {
  @IsUUID()
  subjectId: string;

  /** @example 100 */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(1000)
  maxMarks: number;

  /** Leave out (or null) for no pass mark: marks and ranks only. @example 35 */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  passMarks?: number | null;
}

export class CreateExamTypeDto {
  /** @example Quarterly */
  @IsString()
  @Length(1, 100)
  name: string;

  /** Short code, unique in the organization. @example Q */
  @IsString()
  @Length(1, 20)
  @Matches(CODE, { message: CODE_MESSAGE })
  code: string;

  @IsOptional()
  @IsString()
  @Length(0, 300)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  /** Marks may go below zero (negative marking, e.g. JEE). New exams of the type copy it. */
  @IsOptional()
  @IsBoolean()
  negativeMarks?: boolean;

  /** The type's usual subjects (its pattern). On update, replaces the list. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ExamTypeSubjectDto)
  subjects?: ExamTypeSubjectDto[];
}

export class UpdateExamTypeDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(1, 20)
  @Matches(CODE, { message: CODE_MESSAGE })
  code?: string;

  @IsOptional()
  @IsString()
  @Length(0, 300)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  /** Marks may go below zero (negative marking, e.g. JEE). New exams of the type copy it. */
  @IsOptional()
  @IsBoolean()
  negativeMarks?: boolean;

  /** The type's usual subjects (its pattern). On update, replaces the list. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ExamTypeSubjectDto)
  subjects?: ExamTypeSubjectDto[];
}

// --- Exams ---------------------------------------------------------------------------------------

/** One subject of an exam with its marks. */
export class ExamSubjectDto {
  @IsUUID()
  subjectId: string;

  /** @example 100 */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(1000)
  maxMarks: number;

  /** Leave out (or null) for no pass mark: no PASS / FAIL, only marks and ranks. @example 35 */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  passMarks?: number | null;

  /** @example 2026-12-08 */
  @IsOptional()
  @IsDateString({ strict: true })
  examDate?: string;

  /** What the exam covers in this subject. @example Ch 1-4, Trigonometry */
  @IsOptional()
  @IsString()
  @Length(0, 300)
  portion?: string;

  /** The syllabus chapters of this subject that the exam covers (ADR-0037). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  chapterIds?: string[];
}

/** Another exam on a consolidated report card. */
export class ConsolidatedExamDto {
  @IsUUID()
  examId: string;

  /** Its share in %. @example 20 */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(99.99)
  weight: number;
}

export class CreateExamDto {
  @IsUUID()
  examTypeId: string;

  @IsUUID()
  academicYearId: string;

  /** Unique in the academic year. @example Quarterly exam, December 2026 */
  @IsString()
  @Length(1, 150)
  name: string;

  /** The part of the structure the exam is for: a year, group, stream or one section. */
  @IsUUID()
  classId: string;

  /** One branch; leave it out for every branch. */
  @IsOptional()
  @IsUUID()
  branchId?: string;

  /** @example 2026-12-08 */
  @IsDateString({ strict: true })
  startsOn: string;

  /** @example 2026-12-14 */
  @IsDateString({ strict: true })
  endsOn: string;

  /** The grades for results and report cards; leave out for the organization's default scheme. */
  @IsOptional()
  @IsUUID()
  gradingSchemeId?: string;

  /** Marks may go below zero. Left out = as the exam type says. */
  @IsOptional()
  @IsBoolean()
  negativeMarks?: boolean;

  /**
   * Left out = the exam type's pattern, keeping the subjects that the chosen part of the
   * structure has (ADR-0041).
   */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ExamSubjectDto)
  subjects?: ExamSubjectDto[];

  /**
   * Internal exams of the same year whose marks are added to this exam's (internal + external),
   * ADR-0043. Not for Intermediate colleges.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  internalExamIds?: string[];

  /**
   * The other exams of this exam's consolidated report card, each with its weight in %; this exam
   * takes the rest of 100 (ADR-0043). Schools only.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => ConsolidatedExamDto)
  consolidatedExams?: ConsolidatedExamDto[];
}

/** Changes to an exam. `subjects` (when given) replaces the list: see ExamsService.update. */
export class UpdateExamDto {
  @IsOptional()
  @IsUUID()
  examTypeId?: string;

  /** The grades for results and report cards; null = the organization's default scheme. */
  @IsOptional()
  @IsUUID()
  gradingSchemeId?: string | null;

  @IsOptional()
  @IsString()
  @Length(1, 150)
  name?: string;

  /** Marks may go below zero. Can't be switched off while a mark is below zero. */
  @IsOptional()
  @IsBoolean()
  negativeMarks?: boolean;

  @IsOptional()
  @IsDateString({ strict: true })
  startsOn?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  endsOn?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ExamSubjectDto)
  subjects?: ExamSubjectDto[];

  /**
   * Internal exams of the same year whose marks are added to this exam's (internal + external),
   * ADR-0043. Not for Intermediate colleges.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  internalExamIds?: string[];

  /**
   * The other exams of this exam's consolidated report card, each with its weight in %; this exam
   * takes the rest of 100 (ADR-0043). Schools only.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => ConsolidatedExamDto)
  consolidatedExams?: ConsolidatedExamDto[];
}

export class ExamsQuery {
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  examTypeId?: string;

  @IsOptional()
  @IsIn(['OPEN', 'LOCKED'])
  status?: 'OPEN' | 'LOCKED';
}

// --- Marks ---------------------------------------------------------------------------------------

/** "Which subjects can this exam have?": the part of the structure and the branch. */
export class SubjectOptionsQuery {
  @IsUUID()
  classId: string;

  /** Empty = every branch. */
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class SectionQuery {
  /** A section taking part in the exam. */
  @IsUUID()
  sectionId: string;
}

/** Results: one section or all; a search and one page of the students for the screen. */
export class ResultsQuery {
  @IsOptional()
  @IsUUID()
  sectionId?: string;

  /** Part of a name or an admission number. */
  @IsOptional()
  @IsString()
  @Length(0, 100)
  search?: string;

  /** Only this page of the students (starting at 1). Without it, every student. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  /** Students per page (100 when not given). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;
}

/** One cell of the marks grid. */
export class MarkEntryDto {
  @IsUUID()
  studentId: string;

  @IsUUID()
  subjectId: string;

  /** PRESENT with marks, ABSENT, EXEMPT, or CLEAR to remove an entered mark. */
  @IsIn(['PRESENT', 'ABSENT', 'EXEMPT', 'CLEAR'])
  status: 'PRESENT' | 'ABSENT' | 'EXEMPT' | 'CLEAR';

  /** Below zero only in an exam with negative marks (down to minus the maximum). */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(-1000)
  @Max(1000)
  marks?: number;
}

export class SaveMarksDto {
  @IsUUID()
  sectionId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => MarkEntryDto)
  entries: MarkEntryDto[];
}

/**
 * A CSV of marks, already split into rows by the web app: each row maps a column heading to its
 * text, e.g. { admissionNo: "201602", MAT: "78", PHY: "AB" }.
 */
export class UploadMarksDto {
  /** true = only check, save nothing ("Check the file"). */
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

  /** @example quarterly-junior-mpc.csv */
  @IsOptional()
  @IsString()
  @Length(1, 200)
  fileName?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5000)
  @IsObject({ each: true })
  rows: Record<string, string>[];
}

// --- Part 2 (ADR-0037): grading schemes, report cards, overviews --------------------------------

/** One grade: from `minPercentage` up to the next band. */
export class GradingBandDto {
  /** @example A+ */
  @IsString()
  @Length(1, 10)
  grade: string;

  /** @example 90 */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  minPercentage: number;

  /** For a GPA. @example 10 */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10)
  gradePoint?: number;

  /** Words for the report card. @example Outstanding */
  @IsOptional()
  @IsString()
  @Length(0, 60)
  remark?: string;
}

export class CreateGradingSchemeDto {
  /** @example Board grades */
  @IsString()
  @Length(1, 80)
  name: string;

  /** Used by exams that don't name a scheme. */
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  /** One band must start at 0 %. */
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => GradingBandDto)
  bands: GradingBandDto[];
}

export class UpdateGradingSchemeDto {
  @IsOptional()
  @IsString()
  @Length(1, 80)
  name?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  /** Replaces every band. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => GradingBandDto)
  bands?: GradingBandDto[];
}

export class ReportCardSettingsDto {
  /** @example Progress report */
  @IsOptional()
  @IsString()
  @Length(1, 80)
  title?: string;

  /** Under the organization's name. @example Affiliated to BIEAP, Code 12345 · Kukatpally, Hyderabad */
  @IsOptional()
  @IsString()
  @Length(0, 200)
  headerLine?: string;

  @IsOptional()
  @IsString()
  @Length(0, 300)
  footerNote?: string;

  /** Up to four signature lines at the foot. @example ["Class teacher", "Principal", "Parent"] */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  @Length(1, 30, { each: true })
  signatureLabels?: string[];

  /** The brand color of headings, tables and lines; empty = plain grey. @example #1d4ed8 */
  @IsOptional()
  @Matches(/^(#[0-9a-fA-F]{6})?$/, { message: 'primaryColor must look like #1d4ed8' })
  primaryColor?: string;

  /** Print the logo, very light, in the middle of every page. */
  @IsOptional()
  @IsBoolean()
  watermark?: boolean;
}

/** The settings as typed (not saved yet), to see how a card would look (ADR-0043). */
export class ReportCardPreviewDto extends ReportCardSettingsDto {
  /** Which card; one this type of organization uses. */
  @IsOptional()
  @IsIn(['REPORT_CARD', 'CONSOLIDATED', 'PROGRESS'])
  card?: 'REPORT_CARD' | 'CONSOLIDATED' | 'PROGRESS';

  /** With this branch's name, signature and stamp. */
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

/** The class teacher's remark on one student; empty removes it. */
export class RemarkEntryDto {
  @IsUUID()
  studentId: string;

  /** @example Good progress in Mathematics; needs more practice in Physics. */
  @IsString()
  @Length(0, 300)
  remark: string;
}

export class SaveRemarksDto {
  @IsUUID()
  sectionId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => RemarkEntryDto)
  entries: RemarkEntryDto[];
}

/** Report cards in bulk: one section, or one branch, or (empty) every section the user may see. */
export class ReportCardsQuery {
  @IsOptional()
  @IsUUID()
  sectionId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;
}

/** Consolidated report cards: only the exams that start in the period (ADR-0043). */
export class PeriodQuery {
  /** @example 2026-06-01 */
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;

  /** @example 2027-03-31 */
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;
}

export class ConsolidatedCardsQuery extends ReportCardsQuery {
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;
}

export class YearOverviewQuery {
  @IsUUID()
  academicYearId: string;
}
