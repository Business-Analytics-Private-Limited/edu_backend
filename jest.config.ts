// Unit tests (`npm run test`): files named *.spec.ts next to the code, in every service and in
// libs/common. No database or network needed: other services and the database are replaced by
// test doubles.
import type { Config } from 'jest';

const config: Config = {
  rootDir: '.',
  roots: ['<rootDir>/apps', '<rootDir>/libs'],
  testRegex: '.*\\.spec\\.ts$',
  moduleFileExtensions: ['js', 'json', 'ts'],
  transform: { '^.+\\.ts$': 'ts-jest' },
  moduleNameMapper: { '^@app/common(|/.*)$': '<rootDir>/libs/common/src$1' },
  testEnvironment: 'node',
};

export default config;
