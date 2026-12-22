import { DOCUMENT, Injector, runInInjectionContext } from '@angular/core';
import { NavigationError } from '@angular/router';
import { loadAfterRelease } from './load-after-release';

const CHROME = 'Failed to fetch dynamically imported module: /chunk-A.js';

describe('loadAfterRelease', () => {
    const assign = jest.fn();
    let onLine: boolean;
    let stored: Record<string, string>;
    let isStorageBlocked: boolean;

    const fail = (message: string) => {
        const sessionStorage = {
            getItem: (key: string) => stored[key] ?? null,
            setItem: (key: string, value: string) => {
                if (isStorageBlocked) throw new Error('Blocked');
                stored[key] = value;
            },
        };
        const injector = Injector.create({
            providers: [
                {
                    provide: DOCUMENT,
                    useValue: {
                        location: { assign },
                        defaultView: { navigator: { onLine }, sessionStorage },
                    },
                },
            ],
        });
        runInInjectionContext(injector, () =>
            loadAfterRelease(
                new NavigationError(
                    1,
                    '/enroll/who?x=1',
                    new TypeError(message)
                )
            )
        );
    };

    beforeEach(() => {
        jest.useFakeTimers();
        assign.mockReset();
        onLine = true;
        stored = {};
        isStorageBlocked = false;
    });
    afterEach(() => jest.useRealTimers());

    it.each([
        CHROME,
        'error loading dynamically imported module: /chunk-A.js',
        'Importing a module script failed.',
        "'text/html' is not a valid JavaScript MIME type.",
    ])('loads the page they asked for after "%s"', (message) => {
        fail(message);
        expect(assign).toHaveBeenCalledWith('/enroll/who?x=1');
    });

    it('leaves other errors alone', () => {
        fail('Cannot read properties of undefined');
        expect(assign).not.toHaveBeenCalled();
    });

    it('stays on the page when offline', () => {
        onLine = false;
        fail(CHROME);
        expect(assign).not.toHaveBeenCalled();
    });

    it('does not load over and over, but helps again after a later release', () => {
        fail(CHROME);
        fail(CHROME);
        expect(assign).toHaveBeenCalledTimes(1);
        jest.advanceTimersByTime(61_000);
        fail(CHROME);
        expect(assign).toHaveBeenCalledTimes(2);
    });

    it('does nothing when it could not stop itself repeating', () => {
        isStorageBlocked = true;
        fail(CHROME);
        expect(assign).not.toHaveBeenCalled();
    });
});
