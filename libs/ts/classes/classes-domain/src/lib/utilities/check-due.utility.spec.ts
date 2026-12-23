import { checkDueOn } from './check-due.utility';

const at = (iso: string) => Date.parse(iso);
const NOW = at('2027-01-04T15:00:00Z');

describe('checkDueOn', () => {
    it.each([
        ['two weeks from now', ['2027-03-02T14:00:00Z'], '2027-01-18'],
        [
            'the first class that starts sooner',
            ['2027-01-12T14:00:00Z', '2027-01-09T14:00:00Z'],
            '2027-01-09',
        ],
        [
            'today, when class starts today',
            ['2027-01-04T21:00:00Z'],
            '2027-01-04',
        ],
        [
            'two weeks, once class is under way',
            ['2026-12-01T14:00:00Z'],
            '2027-01-18',
        ],
    ])('is %s', (_, starts, dueOn) => {
        expect(checkDueOn(starts.map(at), NOW)).toBe(dueOn);
    });

    it('goes by the day at school, not in London', () => {
        expect(checkDueOn([], at('2027-01-05T03:00:00Z'))).toBe('2027-01-18');
    });
});
