export default {
  projects: [
    {
      displayName: 'db',
      testEnvironment: 'node',
      testMatch: ['<rootDir>/src/tests/data-layer/**/*.test.mjs'],
      moduleFileExtensions: ['js', 'mjs', 'json'],
      moduleNameMapper: {
        '^(\\.{1,2}/.*)\\.js$': '$1',
      },
      collectCoverageFrom: [
        '<rootDir>/.test-build/src/lib/**/*.js',
        '<rootDir>/.test-build/scripts/mlb/**/*.mjs',
        '<rootDir>/scripts/mlb/dataStore.mjs',
        '!<rootDir>/.test-build/src/lib/chatSentiment.js',
      ],
      coveragePathIgnorePatterns: [
        '/\\.test-build/src/lib/chatSentiment\\.js$',
        '/src/tests/',
      ],
      clearMocks: true,
      transform: {},
    },
    {
      displayName: 'dom',
      testEnvironment: 'jest-environment-jsdom',
      testMatch: ['<rootDir>/src/tests/dom/**/*.test.tsx'],
      setupFiles: ['<rootDir>/jest.polyfills.js'],
      setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
      collectCoverageFrom: [
        '<rootDir>/src/App.tsx',
        '<rootDir>/src/pages/**/*.{ts,tsx}',
        '<rootDir>/src/components/**/*.{ts,tsx}',
      ],
      coveragePathIgnorePatterns: ['/src/tests/'],
      moduleNameMapper: {
        '^(\\.{1,2}/.*)\\.js$': '$1',
        '\\.(svg)$': '<rootDir>/src/tests/dom/svg-mock.cjs',
      },
    },
    {
      displayName: 'server',
      testEnvironment: 'node',
      testMatch: ['<rootDir>/src/tests/server/**/*.test.mjs'],
      moduleFileExtensions: ['js', 'mjs', 'json'],
      clearMocks: true,
      transform: {},
      collectCoverageFrom: ['<rootDir>/server/auth.js'],
    },
  ],
};
