module.exports = {
    displayName: 'classes-class-pages',
    preset: '../../../../jest.preset.js',
    transform: {
        '^.+\\.(ts|mjs|js)$': [
            'ts-jest',
            { tsconfig: '<rootDir>/tsconfig.spec.json' },
        ],
    },
    // marked ships only as an ES module.
    transformIgnorePatterns: ['node_modules/(?!(marked|.*\\.mjs$))'],
    coverageDirectory: '../../../../coverage/libs/ts/classes/class-pages',
};
