import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FIRE_FUNCTIONS } from '@sol/angular/firebase/adapter';
import { ErrorReportService, REPORT_ERRORS } from './error-report.service';

const STACK = `Error: x
    at typedByFern (https://enrollment.mountainsol.org/main-AB_1.js:2:345)
    at chrome-extension://abc/content.js:1:2
    at https://enrollment.mountainsol.org/chunk-Zz9.js:7:89`;

describe('ErrorReportService', () => {
    const send = jest.fn();
    const setUp = (isOn = true) => {
        send.mockReset().mockResolvedValue(undefined);
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                { provide: REPORT_ERRORS, useValue: isOn },
                {
                    provide: FIRE_FUNCTIONS,
                    useValue: {
                        httpsCallable: (name: string) => (data: unknown) =>
                            send(name, data),
                    },
                },
            ],
        });
        return TestBed.inject(ErrorReportService);
    };
    const failure = (message: string, stack = STACK) =>
        Object.assign(new TypeError(message), { stack });

    it('sends what broke and where, without what was typed', () => {
        setUp().report(failure('Bad name "Fern"'));
        expect(send).toHaveBeenCalledWith('reportBrowserError', {
            message: 'TypeError: Bad name …',
            page: '/',
            places: ['main-AB_1.js:2:345', 'chunk-Zz9.js:7:89'],
        });
    });

    it('looks inside a rejected promise', () => {
        setUp().report({ rejection: failure('Broke') });
        expect(send.mock.calls[0][1].message).toBe('TypeError: Broke');
    });

    it('looks inside a failed resource', () => {
        setUp().report(
            new Error('Resource', { cause: failure('getFamily failed') })
        );
        expect(send.mock.calls[0][1].message).toBe(
            'TypeError: getFamily failed'
        );
    });

    it('ignores errors that say nothing', () => {
        const service = setUp();
        service.report(
            new Error('Script error.', { cause: new ErrorEvent('error') })
        );
        service.report(new Error('NG0991'));
        expect(send).not.toHaveBeenCalled();
    });

    it('never sends a thrown value that is not an error', () => {
        setUp().report({ firstName: 'Fern' });
        expect(JSON.stringify(send.mock.calls)).not.toContain('Fern');
    });

    it('sends each problem once, and stops at five', () => {
        const service = setUp();
        for (const letter of 'aabcdefg') service.report(failure(letter));
        expect(send).toHaveBeenCalledTimes(5);
    });

    it('sends nothing when off, offline, or for a browser extension', () => {
        setUp(false).report(failure('Broke'));
        expect(send).not.toHaveBeenCalled();
        TestBed.resetTestingModule();
        const service = setUp();
        const onLine = jest
            .spyOn(navigator, 'onLine', 'get')
            .mockReturnValue(false);
        service.report(failure('Broke'));
        onLine.mockRestore();
        service.report(
            failure('Broke', 'at chrome-extension://abc/content.js:1:2')
        );
        expect(send).not.toHaveBeenCalled();
    });

    it('reports calls that broke, not ones that were refused', () => {
        const service = setUp();
        service.reportFailedCall('getFamily', { code: 'functions/internal' });
        service.reportFailedCall('enroll', {
            code: 'functions/permission-denied',
        });
        service.reportFailedCall('enroll', new Error('Fern'));
        expect(send.mock.calls.map(([, { message }]) => message)).toEqual([
            'getFamily failed with internal',
        ]);
    });

    it('stays quiet when the report itself fails', async () => {
        const service = setUp();
        send.mockRejectedValue(new Error('No connection'));
        expect(() => service.report(failure('Broke'))).not.toThrow();
        await Promise.resolve();
    });
});
