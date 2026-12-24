/**
 * A SMALL ORGANIZATION for unit tests of the services that read the Academic and Tenant
 * services (Students, Attendance, Evaluation, Portal): its type, branches, years, structure,
 * subjects and holidays, served by the real AcademicClient over a fake network.
 *
 *   const world = academicWorld({ type: 'SCHOOL' });       // Class 1 › A at BRANCH, 2026-27
 *   const service = new StudentsService(…, world.tenant, …, world.academic);
 *   world.classes.push({ … });                              // change the data in a test
 *   jest.spyOn(world.academic, 'branch').mockRejectedValueOnce(…)   // or one answer
 *
 * The ids below (SECTION_A, YEAR …) are the defaults' ids.
 */
import { NotFoundException } from '@nestjs/common';
import type { ClassInfo } from '../academic/class-tree';
import {
  AcademicClient,
  type AcademicYearInfo,
  type BranchInfo,
  type ChapterInfo,
  type HolidayInfo,
  type SubjectInfo,
} from '../clients/academic.client';
import type { ServiceClient } from '../clients/service-client';
import type { OrganizationInfo, TenantClient } from '../clients/tenant.client';
import { PRESETS, type OrganizationType } from '../organization-types';
import { BRANCH, fake, ORG, OTHER_BRANCH } from './fakes';

export const YEAR = '0193d000-0000-7000-8000-000000000001';
export const NEXT_YEAR = '0193d000-0000-7000-8000-000000000002';
export const CLASS_1 = '0193e000-0000-7000-8000-000000000001';
export const CLASS_2 = '0193e000-0000-7000-8000-000000000002';
export const SECTION_A = '0193e000-0000-7000-8000-00000000000a';
export const SECTION_B = '0193e000-0000-7000-8000-00000000000b';
export const SECTION_2A = '0193e000-0000-7000-8000-0000000002aa';
export const OTHER_SECTION = '0193e000-0000-7000-8000-0000000000ff';
export const MATHS = '0193f000-0000-7000-8000-000000000001';
export const SCIENCE = '0193f000-0000-7000-8000-000000000002';

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

export const klass = (c: Partial<ClassInfo> & Pick<ClassInfo, 'id' | 'name'>): ClassInfo =>
  ({
    organizationId: ORG,
    parentId: null,
    branchId: null,
    level: 1,
    code: c.name.toUpperCase(),
    sortOrder: 0,
    isActive: true,
    builtIn: false,
    placeholder: false,
    longTerm: false,
    nextClassId: null,
    ...c,
  }) as ClassInfo;

export interface World {
  organization: OrganizationInfo;
  branches: BranchInfo[];
  years: AcademicYearInfo[];
  classes: ClassInfo[];
  subjects: SubjectInfo[];
  chapters: ChapterInfo[];
  classSubjects: { classId: string; subjectId: string }[];
  holidays: (HolidayInfo & { branchId: string | null })[];
}

/**
 * A school by default: Class 1 (sections A and B at BRANCH, one at OTHER_BRANCH) moving on to
 * Class 2 (section 2A at BRANCH); years 2026-27 (active) and 2027-28 (planned); Mathematics and
 * Science on Class 1; Sunday off.
 */
export function academicWorld(changes: Partial<World> & { type?: OrganizationType } = {}) {
  const type = changes.type ?? 'SCHOOL';
  const world: World = {
    organization: {
      id: ORG,
      name: 'Sri Vidya',
      slug: 'sri-vidya',
      code: 'SV',
      type,
      status: 'ACTIVE',
      levelNames: [...PRESETS[type].levels],
      weeklyOffDays: [0],
      timeZone: 'Asia/Kolkata',
      admissionNumbering: 'AUTOMATIC',
      admissionNoPattern: '{CODE}{YY}{SEQ:4}',
      contactName: null,
      contactEmail: null,
      contactPhone: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      enabledModules: ['academic', 'students', 'attendance', 'portal', 'imports', 'evaluation'],
      ...changes.organization,
    },
    branches: changes.branches ?? [
      { id: BRANCH, organizationId: ORG, name: 'Main', code: 'MAIN', status: 'ACTIVE' },
      { id: OTHER_BRANCH, organizationId: ORG, name: 'North', code: 'NORTH', status: 'ACTIVE' },
    ],
    years: changes.years ?? [
      {
        id: YEAR,
        organizationId: ORG,
        name: '2026-27',
        startsOn: day('2026-06-01'),
        endsOn: day('2027-03-31'),
        status: 'ACTIVE',
      },
      {
        id: NEXT_YEAR,
        organizationId: ORG,
        name: '2027-28',
        startsOn: day('2027-06-01'),
        endsOn: day('2028-03-31'),
        status: 'PLANNED',
      },
    ],
    classes: changes.classes ?? [
      klass({ id: CLASS_1, name: 'Class 1', code: 'C1', sortOrder: 1, nextClassId: CLASS_2 }),
      klass({ id: CLASS_2, name: 'Class 2', code: 'C2', sortOrder: 2 }),
      klass({ id: SECTION_A, name: 'A', parentId: CLASS_1, branchId: BRANCH, level: 2 }),
      klass({
        id: SECTION_B,
        name: 'B',
        parentId: CLASS_1,
        branchId: BRANCH,
        level: 2,
        sortOrder: 1,
      }),
      klass({ id: SECTION_2A, name: '2A', parentId: CLASS_2, branchId: BRANCH, level: 2 }),
      klass({ id: OTHER_SECTION, name: 'N1', parentId: CLASS_1, branchId: OTHER_BRANCH, level: 2 }),
    ],
    subjects: changes.subjects ?? [
      { id: MATHS, organizationId: ORG, name: 'Mathematics', code: 'MAT', isActive: true },
      { id: SCIENCE, organizationId: ORG, name: 'Science', code: 'SCI', isActive: true },
    ],
    chapters: changes.chapters ?? [],
    classSubjects: changes.classSubjects ?? [
      { classId: CLASS_1, subjectId: MATHS },
      { classId: CLASS_1, subjectId: SCIENCE },
    ],
    holidays: changes.holidays ?? [],
  };

  const pick = <T extends { id: string }>(rows: T[], ids?: string[]) =>
    ids ? rows.filter((r) => ids.includes(r.id)) : rows;
  const active = <T extends { isActive: boolean }>(rows: T[], only?: boolean) =>
    only ? rows.filter((r) => r.isActive) : rows;

  /** Answers the Academic service's internal routes from the data above. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const answer = (path: string, query: Record<string, any> = {}): unknown => {
    const rest = path.replace(`/internal/organizations/${ORG}`, '');
    const branch = rest.match(/^\/branches\/(.+)$/);
    if (branch) {
      const found = world.branches.find((b) => b.id === branch[1]);
      if (!found) throw new NotFoundException('Branch not found');
      return found;
    }
    switch (rest) {
      case '/branches':
        return pick(world.branches, query.ids);
      case '/classes':
        return world.classes;
      case '/academic-years':
        return pick(world.years, query.ids);
      case '/academic-years/on': {
        const on = day(query.date);
        return { year: world.years.find((y) => y.startsOn <= on && y.endsOn >= on) ?? null };
      }
      case '/subjects':
        return active(pick(world.subjects, query.ids), query.activeOnly);
      case '/chapters':
        return active(pick(world.chapters, query.ids), query.activeOnly);
      case '/class-subjects':
        return world.classSubjects;
      case '/holidays':
        return world.holidays.filter(
          (h) =>
            (h.branchId === null || h.branchId === query.branchId) &&
            h.startsOn <= day(query.to) &&
            h.endsOn >= day(query.from),
        );
    }
    throw new Error(`academicWorld: no answer for ${path}`);
  };

  const network = fake<ServiceClient>();
  network.get.mockImplementation(async (_service: string, path: string, options = {}) =>
    answer(path, (options as { query?: Record<string, unknown> }).query),
  );
  const tenant = fake<TenantClient>();
  tenant.organization.mockImplementation(async () => world.organization);
  const academic = new AcademicClient(network, tenant);
  for (const method of Object.getOwnPropertyNames(AcademicClient.prototype)) {
    if (method !== 'constructor') jest.spyOn(academic, method as keyof AcademicClient);
  }
  return Object.assign(world, { academic, tenant, network });
}
