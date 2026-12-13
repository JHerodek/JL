/** @type {import('jest').Config} */
export default {
  preset: 'jest-expo',
  testMatch: [
    '<rootDir>/src/**/*.test.ts',
    '<rootDir>/src/**/*.test.tsx',
    '<rootDir>/plugins/**/*.test.ts',
  ],
};
