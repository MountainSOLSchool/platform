import {
    describeProgress,
    expiredScreens,
    isScreenName,
    packAnswers,
} from './progress';

const now = new Date('2026-12-21T12:00:00.000Z');
const stored = {
    going: ['juniper', 'gone'],
    unfinished: {
        home: {
            answers: '{"address":{"street":"12 S"}}',
            savedAt: '2026-12-20T12:00:00.000Z',
        },
        'juniper-health': {
            answers: '{"health":{}}',
            savedAt: '2026-11-01T12:00:00.000Z',
        },
    },
};

describe('progress', () => {
    it("gives back recent answers and only this family's children", () => {
        expect(describeProgress(stored, ['juniper'], now)).toEqual({
            going: ['juniper'],
            unfinished: { home: { address: { street: '12 S' } } },
        });
        expect(expiredScreens(stored, now)).toEqual(['juniper-health']);
    });

    it('knows the difference between nobody chosen and nobody going', () => {
        expect(describeProgress({}, [], now).going).toBeUndefined();
        expect(describeProgress({ going: [] }, [], now).going).toEqual([]);
    });

    it('refuses screen names and answers the page would never send', () => {
        expect(isScreenName('abc123-health')).toBe(true);
        for (const name of ['', 'a.b', 'a/b', 7, undefined]) {
            expect(isScreenName(name)).toBe(false);
        }
        expect(packAnswers({ a: 'x'.repeat(40_000) })).toBeUndefined();
        expect(packAnswers(undefined)).toBeUndefined();
    });
});
