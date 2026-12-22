import { boundedRecaptchaProvider, startAppCheck } from './sol-app-check';

const mockGetToken = jest.fn();
const mockInitialize = jest.fn();
jest.mock('firebase/app-check', () => ({
    initializeAppCheck: (...args: Array<unknown>) => mockInitialize(...args),
    ReCaptchaEnterpriseProvider: class {
        getToken() {
            return mockGetToken();
        }
    },
}));

describe('App Check', () => {
    beforeEach(() => jest.resetAllMocks());

    it('stays off until there is a site key', () => {
        startAppCheck({} as never, '');
        expect(mockInitialize).not.toHaveBeenCalled();
        startAppCheck({} as never, 'key');
        expect(mockInitialize).toHaveBeenCalledTimes(1);
    });

    it('does not break the site if it cannot start', () => {
        jest.spyOn(console, 'warn').mockImplementation();
        mockInitialize.mockImplementation(() => {
            throw new Error('blocked');
        });
        expect(() => startAppCheck({} as never, 'key')).not.toThrow();
    });

    it('passes a token through', async () => {
        mockGetToken.mockResolvedValue({ token: 'token' });
        await expect(
            boundedRecaptchaProvider('key', 20).getToken()
        ).resolves.toEqual({ token: 'token' });
    });

    it('gives up on a blocked reCAPTCHA, then waits no more', async () => {
        mockGetToken.mockReturnValue(new Promise(() => undefined));
        const provider = boundedRecaptchaProvider('key', 20);
        await expect(provider.getToken()).rejects.toThrow('did not answer');
        await expect(provider.getToken()).rejects.toThrow('did not load');
        expect(mockGetToken).toHaveBeenCalledTimes(1);
    });
});
