module.exports = {
    displayName: 'functions-integration-tests',
    preset: '../../jest.preset.js',
    testEnvironment: 'node',
    transform: {
        '^.+\\.[tj]s$': 'ts-jest',
    },
    moduleFileExtensions: ['ts', 'js'],
    coverageDirectory: '../../coverage/apps/functions-integration-tests',
    setupFilesAfterEnv: ['./src/setup.ts'],
    // The Braintree sandbox tier runs separately (jest.sandbox.config.ts).
    testPathIgnorePatterns: ['/node_modules/', '/src/sandbox/'],
};
