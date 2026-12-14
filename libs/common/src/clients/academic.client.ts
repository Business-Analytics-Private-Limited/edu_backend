/**
 * Calls to the Academic service: branches, academic years and the academic structure
 * (ADR-0030, ADR-0040).
 */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ClassInfo, ClassTree } from '../academic/class-tree';
import type { CurrentUser } from '../current-user';
import { sectionLevel } from '../organization-types';
import { ServiceClient } from './service-client';
import { TenantClient, type OrganizationType } from './tenant.client';

export interface BranchInfo {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface AcademicYearInfo {
  id: string;
  organizationId: string;
  name: string;
  startsOn: Date;
  endsOn: Date;
  status: 'PLANNED' | 'ACTIVE' | 'CLOSED';
}

export interface SubjectInfo {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  isActive: boolean;
}

export interface ChapterInfo {
  id: string;
  organizationId: string;
  subjectId: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface HolidayInfo {
  name: string;
  startsOn: Date;
  endsOn: Date;
}

type Dated<T> = Omit<T, 'startsOn' | 'endsOn'> & { startsOn: string; endsOn: string };

/** Dates come as text over HTTP; the services work with Date (as Prisma gives them). */
const withDates = <T extends { startsOn: Date; endsOn: Date }>(row: Dated<T>): T =>
  ({ ...row, startsOn: new Date(row.startsOn), endsOn: new Date(row.endsOn) }) as T;

@Injectable()
export class AcademicClient {
  constructor(
    private readonly client: ServiceClient,
    private readonly tenant: TenantClient,
  ) {}

  // --- Branches ---------------------------------------------------------------------------------

  /** Branches of an organization (all, or these ids). */
  branches(organizationId: string, ids?: string[]): Promise<BranchInfo[]> {
    return this.client.get<BranchInfo[]>(
      'academic',
      `/internal/organizations/${organizationId}/branches`,
      { query: { ids } },
    );
  }

  /** One branch: 404 "Branch not found" when it isn't the organization's. */
  branch(organizationId: string, branchId: string): Promise<BranchInfo> {
    return this.client.get<BranchInfo>(
      'academic',
      `/internal/organizations/${organizationId}/branches/${branchId}`,
    );
  }

  /** A new organization's built-in structure and its branches. */
  setupOrganization(
    organizationId: string,
    setup: { type: OrganizationType; branches: { name: string; code: string }[] },
    as: CurrentUser,
  ) {
    return this.client.post<void>('academic', `/internal/organizations/${organizationId}/setup`, {
      as,
      body: setup,
    });
  }

  /** Undoes setupOrganization when creating the organization failed later on. */
  removeOrganization(organizationId: string) {
    return this.client.delete<void>('academic', `/internal/organizations/${organizationId}`);
  }

  /**
   * Before an organization's type changes: refused (400) once it has a structure or students;
   * otherwise the built-in structure is replaced by the new type's.
   */
  changeType(organizationId: string, type: OrganizationType, as: CurrentUser) {
    return this.client.post<void>(
      'academic',
      `/internal/organizations/${organizationId}/change-type`,
      { as, body: { type } },
    );
  }

  /** Branches and sections of one organization (super admin's organization page). */
  organizationSummary(organizationId: string) {
    return this.client.get<{
      branches: Pick<BranchInfo, 'id' | 'name' | 'code' | 'status'>[];
      classes: number;
    }>('academic', `/internal/organizations/${organizationId}/summary`);
  }

  /** Number of branches per organization. */
  branchCounts(organizationIds: string[]) {
    return this.client.get<Record<string, number>>(
      'academic',
      '/internal/organizations/branch-counts',
      { query: { ids: organizationIds } },
    );
  }

  /** Branches of every organization together (super admin dashboard). */
  async branchTotal(): Promise<number> {
    const { branches } = await this.client.get<{ branches: number }>('academic', '/internal/stats');
    return branches;
  }

  // --- Structure and calendar (for Students, Attendance, Evaluation, Portal) --------------------

  /** Every class and section of the organization. */
  classes(organizationId: string): Promise<ClassInfo[]> {
    return this.client.get<ClassInfo[]>(
      'academic',
      `/internal/organizations/${organizationId}/classes`,
    );
  }

  /** The whole structure as a tree, for labels ("Junior › MPC › A") and lookups. */
  async classTree(organizationId: string): Promise<ClassTree> {
    return new ClassTree(await this.classes(organizationId));
  }

  /**
   * A section (a class of the last level, at a branch). 404 "Section not found" when it isn't the
   * organization's; 400 with `notASection` when it is a class above sections.
   */
  async section(
    organizationId: string,
    classId: string,
    notASection = 'Attendance is marked per section',
  ): Promise<ClassInfo & { branchId: string }> {
    const [tree, organization] = await Promise.all([
      this.classTree(organizationId),
      this.tenant.organization(organizationId),
    ]);
    const section = tree.get(classId);
    if (!section) throw new NotFoundException('Section not found');
    if (section.level !== sectionLevel(organization.type) || !section.branchId) {
      throw new BadRequestException(notASection);
    }
    return { ...section, branchId: section.branchId };
  }

  /** The active sections of a branch, with labels. */
  async sectionsOf(organizationId: string, branchId: string) {
    const [tree, organization] = await Promise.all([
      this.classTree(organizationId),
      this.tenant.organization(organizationId),
    ]);
    const level = sectionLevel(organization.type);
    return tree.classes
      .filter((c) => c.branchId === branchId && c.isActive && c.level === level)
      .map((c) => ({ id: c.id, name: tree.label(c.id) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Academic years: all of the organization's, or these (unknown ids are left out). */
  async academicYears(organizationId: string, ids?: string[]): Promise<AcademicYearInfo[]> {
    if (ids && ids.length === 0) return [];
    const rows = await this.client.get<Dated<AcademicYearInfo>[]>(
      'academic',
      `/internal/organizations/${organizationId}/academic-years`,
      { query: { ids: ids && [...new Set(ids)] } },
    );
    return rows.map((row) => withDates<AcademicYearInfo>(row));
  }

  /** One academic year of the organization, or null. */
  async academicYear(organizationId: string, id: string): Promise<AcademicYearInfo | null> {
    const [year] = await this.academicYears(organizationId, [id]);
    return year ?? null;
  }

  /** The academic year that covers a day, or null. */
  async yearOn(organizationId: string, date: Date): Promise<AcademicYearInfo | null> {
    const { year } = await this.client.get<{ year: Dated<AcademicYearInfo> | null }>(
      'academic',
      `/internal/organizations/${organizationId}/academic-years/on`,
      { query: { date: date.toISOString().slice(0, 10) } },
    );
    return year ? withDates<AcademicYearInfo>(year) : null;
  }

  /** Subjects: all, or these; only those in use with activeOnly. Sorted by name. */
  subjects(
    organizationId: string,
    filter: { ids?: string[]; activeOnly?: boolean } = {},
  ): Promise<SubjectInfo[]> {
    if (filter.ids && filter.ids.length === 0) return Promise.resolve([]);
    return this.client.get<SubjectInfo[]>(
      'academic',
      `/internal/organizations/${organizationId}/subjects`,
      { query: { ids: filter.ids && [...new Set(filter.ids)], activeOnly: filter.activeOnly } },
    );
  }

  /** Syllabus chapters: all, or these; only those in use with activeOnly. In syllabus order. */
  chapters(
    organizationId: string,
    filter: { ids?: string[]; activeOnly?: boolean } = {},
  ): Promise<ChapterInfo[]> {
    if (filter.ids && filter.ids.length === 0) return Promise.resolve([]);
    return this.client.get<ChapterInfo[]>(
      'academic',
      `/internal/organizations/${organizationId}/chapters`,
      { query: { ids: filter.ids && [...new Set(filter.ids)], activeOnly: filter.activeOnly } },
    );
  }

  /** Which subjects each class has (attached at any level; classes below inherit them). */
  classSubjects(organizationId: string): Promise<{ classId: string; subjectId: string }[]> {
    return this.client.get<{ classId: string; subjectId: string }[]>(
      'academic',
      `/internal/organizations/${organizationId}/class-subjects`,
    );
  }

  /** Holidays of the organization and of a branch that touch a date range. */
  async holidays(
    organizationId: string,
    branchId: string,
    from: Date,
    to: Date,
  ): Promise<HolidayInfo[]> {
    const rows = await this.client.get<Dated<HolidayInfo>[]>(
      'academic',
      `/internal/organizations/${organizationId}/holidays`,
      {
        query: {
          branchId,
          from: from.toISOString().slice(0, 10),
          to: to.toISOString().slice(0, 10),
        },
      },
    );
    return rows.map((row) => withDates<HolidayInfo>(row));
  }

  /** The organization's weekly off days (Academic → Calendar; kept with the organization). */
  async weeklyOffDays(organizationId: string): Promise<number[]> {
    return (await this.tenant.organization(organizationId)).weeklyOffDays;
  }
}
