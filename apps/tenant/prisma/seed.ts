/**
 * Fills the Tenant service's database with what every installation needs (`npm run db:seed`,
 * safe to repeat): the list of modules the super admin can switch on for organizations.
 */
import { PrismaClient } from '@eduplatform/prisma-tenant';

const prisma = new PrismaClient();

/** The modules of EduPlatform v1 (docs/05-module-catalog.md). */
const MODULES = [
  {
    key: 'academic',
    name: 'Academic',
    description: 'Academic years, year / group / section structure, subjects, holidays',
    dependsOn: [],
    sortOrder: 1,
  },
  {
    key: 'students',
    name: 'Students',
    description: 'Admissions, student profiles, guardians, documents, promotion',
    dependsOn: ['academic'],
    sortOrder: 2,
  },
  {
    key: 'attendance',
    name: 'Attendance',
    description: 'Manual and biometric attendance, corrections, reports',
    dependsOn: ['academic', 'students'],
    sortOrder: 3,
  },
  {
    key: 'portal',
    name: 'Parent and student portal',
    description: 'Parents and students see profile and attendance',
    dependsOn: ['students'],
    sortOrder: 4,
  },
  {
    key: 'imports',
    name: 'Data import',
    description: 'Import students and other data from CSV / Excel files',
    dependsOn: ['academic', 'students'],
    sortOrder: 5,
  },
  {
    key: 'evaluation',
    name: 'Evaluation',
    description: 'Exam types, exams with subjects and marks, marks upload, results',
    dependsOn: ['academic', 'students'],
    sortOrder: 6,
  },
];

async function main() {
  for (const module of MODULES) {
    await prisma.module.upsert({ where: { key: module.key }, update: module, create: module });
  }
  console.log(`Modules: ${MODULES.map((m) => m.key).join(', ')}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
