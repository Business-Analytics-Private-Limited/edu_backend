/**
 * The apps that make up the backend, for the start scripts (keep in line with
 * libs/common/src/services.ts). The gateway starts last.
 */
export const SERVICE_APPS = [
  'tenant',
  'identity',
  'academic',
  'students',
  'attendance',
  'evaluation',
  'files',
  'audit',
  'portal',
];
export const ALL_APPS = [...SERVICE_APPS, 'gateway'];
