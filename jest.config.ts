// Unit tests (`npm run test`): files named *.spec.ts next to the code, in every service and in
// libs/common. No database or network needed: other services and the database are replaced by
// test doubles.
import type { Config } from 'jest';

const config: Config = {
  rootDir: '.',
  roots: ['<rootDir>/apps', '<rootDir>/libs'],
  testRegex: '.*\\.spec\\.ts$',
  moduleFileExtensions: ['js', 'json', 'ts'],
  // Types are checked by `npm run typecheck`; here the tests only run (much faster).
  transform: { '^.+\\.ts$': ['ts-jest', { isolatedModules: true }] },
  moduleNameMapper: { '^@app/common(|/.*)$': '<rootDir>/libs/common/src$1' },
  testEnvironment: 'node',
  // Decorators (class-validator, Nest) need it, as in the running app.
  setupFiles: ['reflect-metadata'],

  // `npm run test:cov` (and CI): at least 80 % of the code must run in unit tests (ADR-0040).
  collectCoverageFrom: [
    '{apps,libs}/*/src/**/*.ts',
    '!**/*.spec.ts',
    // Only starts the app; the app itself (app.ts) is covered.
    '!**/main.ts',
    // The test helpers themselves.
    '!libs/common/src/testing/**',
  ],
  coverageReporters: ['text-summary', 'html', 'json-summary'],
  coverageThreshold: {
    global: { lines: 80, statements: 80, functions: 80, branches: 70 },
  },
};

export default config;
