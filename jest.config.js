/** Engine + crypto unit tests (pure TS, no React Native). */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  transform: {
    '^.+\\.[tj]sx?$': ['ts-jest', { tsconfig: { allowJs: true, esModuleInterop: true, module: 'commonjs', target: 'es2022', strict: true, isolatedModules: true, rootDir: '.', types: ['jest', 'node'] }, diagnostics: { ignoreCodes: [151002] } }],
  },
  transformIgnorePatterns: ['/node_modules/(?!@noble)'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
};
