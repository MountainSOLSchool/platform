import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanErrorMessage } from '@sol/ts/firebase/api-types';
import { cleanReport } from './clean-report';

const PRIVATE =
    /fern|wren|sample|peanut|heron|parent|example|555|0117|2016|maple|x7Kq|oobCode/i;

describe('cleanErrorMessage', () => {
    it.each([
        `Unexpected token 'F', "Fern Sample"... is not valid JSON`,
        `Unexpected token F in JSON: "Fern said \\"peanut\\" and`,
        "Cannot find control with name: 'Fern'",
        'Cannot read properties of undefined (reading `Wren`)',
        'Bad value “peanut allergy”',
        'No account for parent.one@example.com',
        'Call (304) 555-0117 or 304-555-0117',
        'Invalid date 2016-04-09',
        'Http failure response for https://example.com/enroll/child/x7Kq?name=Fern: 0',
        'Cannot match any routes: /enroll/child/x7Kq9mZp2LwRt5Yb8NcD',
        'Failed to load /enroll/sign-in/finish?oobCode=abc123',
        'Student x7Kq9mZp2LwRt5Yb8NcD is missing',
        `"Fern's codeword is heron" is wrong`,
        '"Fern""Wren"',
        `Bad "Fern said "peanut" twice" here`,
        `Bad 'Fern "Wren" heron' and "it' s heron"`,
        'Cut off "Fern \\',
        'name="Fern"',
        'Call(304) 555-0117',
        'Fern2016 is taken',
    ])('takes out what could be personal: %s', (message) => {
        expect(cleanErrorMessage(message)).not.toMatch(PRIVATE);
    });

    it.each([
        [
            "TypeError: Cannot read properties of null (reading 'x')",
            /^TypeError: Cannot read properties of null/,
        ],
        [
            "Error: NG0991: Resource can't be read",
            /^Error: NG0991: Resource can't be read$/,
        ],
        ['getFamily failed with internal', /^getFamily failed with internal$/],
    ])('keeps what says what broke: %s', (message, expected) => {
        expect(cleanErrorMessage(message)).toMatch(expected);
    });

    it('has no lookbehind, which stops the whole site in older Safari', () => {
        const source = readFileSync(
            resolve(
                __dirname,
                '../../../../../ts/firebase/api-types/src/lib/browser-error.types.ts'
            ),
            'utf8'
        );
        expect(source).toContain('cleanErrorMessage');
        expect(source).not.toMatch(/\(\?<[=!]/);
    });

    it('stays short, and quick on something huge', () => {
        const started = Date.now();
        expect(
            cleanErrorMessage('ab "'.repeat(1_000_000)).length
        ).toBeLessThanOrEqual(200);
        expect(Date.now() - started).toBeLessThan(200);
    });
});

describe('cleanReport', () => {
    const report = {
        message: 'Error: broke',
        page: '/enroll/child/:childId',
        places: ['main-A_b1.js:1:23'],
    };

    it('accepts a real one', () => {
        expect(cleanReport(report)).toEqual(report);
    });

    it.each([
        ['nothing', undefined],
        ['text', 'hello'],
        ['no message', { ...report, message: '' }],
        ['a message that is not text', { ...report, message: { a: 1 } }],
        ['a page with a query', { ...report, page: '/enroll?name=Fern' }],
        [
            'a page that is an address',
            { ...report, page: 'https://example.com' },
        ],
        ['places that are not a list', { ...report, places: 'main.js:1:1' }],
    ])('refuses %s', (_what, data) => {
        expect(cleanReport(data)).toBeUndefined();
    });

    it('cleans what a visitor could send by hand', () => {
        expect(
            cleanReport({
                message: 'Click https://example.com now',
                page: '/',
                places: ['main.js:1:2', 'https://example.com', 7],
                extra: 'Fern',
            })
        ).toEqual({
            message: 'Click [address] now',
            page: '/',
            places: ['main.js:1:2'],
        });
    });
});
