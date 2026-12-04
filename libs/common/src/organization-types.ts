/**
 * THE TYPES OF ORGANIZATION (ADR-0030) and the levels of each type's academic structure. Shared
 * because several services need them: Tenant (a new organization's level names), Academic (the
 * structure), Students (promotion follows the year level).
 *
 *   SCHOOL         Class -> Section
 *   INTERMEDIATE   Year -> Group -> Stream -> Section
 *   DEGREE         Course -> Specialization -> Year -> Section
 *   ENGINEERING    (same as DEGREE)
 *
 * The YEAR LEVEL is the level whose classes are a year of study (promotion moves students
 * along it). The last level is always the SECTION, where students are placed.
 */
export type OrganizationType = 'SCHOOL' | 'INTERMEDIATE' | 'DEGREE' | 'ENGINEERING';

export interface Preset {
  /** Level names, top to bottom; the organization may rename them, not add or remove. */
  levels: string[];
  /** Which level (1 = top) is the year of study. */
  yearLevel: number;
}

export const PRESETS: Record<OrganizationType, Preset> = {
  SCHOOL: { levels: ['Class', 'Section'], yearLevel: 1 },
  INTERMEDIATE: { levels: ['Year', 'Group', 'Stream', 'Section'], yearLevel: 1 },
  DEGREE: { levels: ['Course', 'Specialization', 'Year', 'Section'], yearLevel: 3 },
  ENGINEERING: { levels: ['Course', 'Specialization', 'Year', 'Section'], yearLevel: 3 },
};

/** The number of levels of a type: the last one is the section. */
export function sectionLevel(type: OrganizationType): number {
  return PRESETS[type].levels.length;
}
