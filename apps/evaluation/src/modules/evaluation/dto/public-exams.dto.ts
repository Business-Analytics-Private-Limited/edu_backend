/**
 * What the public exam endpoints accept (ADR-0042).
 */
import { PublicExamStage } from '@eduplatform/prisma-evaluation';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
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
import { PaginationQuery } from '@app/common/pagination';

const CODE = /^[A-Za-z0-9_-]+$/;
const CODE_MESSAGE = 'code may only contain letters, digits, _ and -';

/** A paper, e.g. Maths 1A, 75 marks. */
export class PublicExamPaperDto {
  /** Unique in the exam; also a heading of the result sheet. @example M1A */
  @IsString()
  @Length(1, 20)
  @Matches(CODE, { message: CODE_MESSAGE })
  code: string;

  /** @example Maths 1A */
  @IsString()
  @Length(1, 60)
  name: string;

  /** @example 75 */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(1000)
  maxMarks: number;
}

export class CreatePublicExamTypeDto {
  /** @example Jr Inter IPE */
  @IsString()
  @Length(1, 100)
  name: string;

  /** @example JR-IPE */
  @IsString()
  @Length(1, 20)
  @Matches(CODE, { message: CODE_MESSAGE })
  code: string;

  /** The board stages make up the overall percentage; ENTRANCE may have marks below zero. */
  @IsEnum(PublicExamStage)
  stage: PublicExamStage;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PublicExamPaperDto)
  papers: PublicExamPaperDto[];
}

export class UpdatePublicExamTypeDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsEnum(PublicExamStage)
  stage?: PublicExamStage;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  /** Replaces the list, matched by code. A paper with marks can't be removed. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PublicExamPaperDto)
  papers?: PublicExamPaperDto[];
}

export class PublicExamResultsQuery extends PaginationQuery {
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsUUID()
  typeId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  /** An admission number, or part of a hall ticket number. */
  @IsOptional()
  @IsString()
  @Length(0, 40)
  search?: string;
}

/** A result sheet, already split into rows by the web app: { heading: text }. */
export class UploadPublicResultsDto {
  @IsUUID()
  typeId: string;

  @IsUUID()
  academicYearId: string;

  /** true = only check, save nothing. */
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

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
