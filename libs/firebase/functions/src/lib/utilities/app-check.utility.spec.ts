import { appCheckMode, passesAppCheck } from './app-check.utility';

const mockVerify = jest.fn();
jest.mock('firebase-admin/app', () => ({
    getApps: () => [],
    initializeApp: jest.fn(),
}));
jest.mock('firebase-admin/app-check', () => ({
    getAppCheck: () => ({ verifyToken: mockVerify }),
}));

const withToken = (token?: string) => ({
    headers: { 'x-firebase-appcheck': token },
});

describe('App Check', () => {
    beforeEach(() => {
        jest.spyOn(console, 'log').mockImplementation();
        mockVerify.mockReset().mockImplementation(async (token) => {
            if (token !== 'good') throw new Error('invalid');
        });
    });

    it.each([
        ['enforce', 'enforce'],
        [' Monitor ', 'monitor'],
        ['enforced', 'off'],
        [undefined, 'off'],
    ])('reads APP_CHECK_MODE=%p as %p', (value, mode) => {
        expect(appCheckMode(value)).toBe(mode);
    });

    it.each([
        ['enforce', 'good', true],
        ['enforce', 'bad', false],
        ['enforce', undefined, false],
        ['monitor', 'bad', true],
        ['monitor', undefined, true],
        ['off', undefined, true],
    ] as const)('%s with token %p passes: %p', async (mode, token, passes) => {
        expect(await passesAppCheck(withToken(token), 'donate', mode)).toBe(
            passes
        );
    });
});
