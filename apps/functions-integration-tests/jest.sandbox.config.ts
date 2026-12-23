// Braintree sandbox tier: the same emulator-backed suite setup, but only the
// specs under src/sandbox, which hit the real Braintree sandbox.
module.exports = {
    displayName: 'functions-integration-tests-sandbox',
    preset: '../../jest.preset.js',
    testEnvironment: 'node',
    transform: {
        '^.+\\.[tj]s$': 'ts-jest',
    },
    moduleFileExtensions: ['ts', 'js'],
    testMatch: ['<rootDir>/src/sandbox/**/*.spec.ts'],
    testTimeout: 60000,
    setupFilesAfterEnv: ['./src/setup.ts'],
};
