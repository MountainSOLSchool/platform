import { readCodes, readPicks, writeCodes, writePicks } from './basket-storage';

const KEY = 'sol-enroll-picks-v1';

describe('picks storage', () => {
    beforeEach(() => localStorage.clear());

    it('reads back what was written', () => {
        const picks = { a: { semesterId: 's', amount: 60, optionIds: ['o'] } };
        writePicks(picks);
        expect(readPicks()).toEqual(picks);
    });

    it.each([
        'not json',
        'null',
        '[]',
        '{"a":{"semesterId":1}}',
        '{"a":{"semesterId":"s","optionIds":[],"amount":1e999}}',
    ])('starts empty when storage holds %s', (saved) => {
        localStorage.setItem(KEY, saved);
        expect(readPicks()).toEqual({});
    });
});

describe('discount code storage', () => {
    beforeEach(() => sessionStorage.clear());

    it('reads back what was written, in this tab only', () => {
        writeCodes(['FERN10']);
        expect(readCodes()).toEqual(['FERN10']);
        expect(JSON.stringify(localStorage)).not.toContain('FERN10');
    });

    it.each(['not json', 'null', '{}', '[1]'])(
        'starts empty when storage holds %s',
        (saved) => {
            sessionStorage.setItem('sol-enroll-codes-v1', saved);
            expect(readCodes()).toEqual([]);
        }
    );
});
