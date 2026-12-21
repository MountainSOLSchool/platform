import { readPicks, writePicks } from './basket-storage';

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
