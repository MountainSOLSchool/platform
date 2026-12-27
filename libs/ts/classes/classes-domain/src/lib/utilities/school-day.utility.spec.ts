import { endOfSchoolDay, startOfSchoolDay } from './school-day.utility';

const iso = (ms: number) => new Date(ms).toISOString();

describe('the school day', () => {
    it.each([
        [
            'winter',
            '2027-01-08T05:00:00Z',
            '2027-01-08T05:00:00.000Z',
            '2027-01-09T04:59:59.999Z',
        ],
        [
            'summer',
            '2027-07-09T04:00:00Z',
            '2027-07-09T04:00:00.000Z',
            '2027-07-10T03:59:59.999Z',
        ],
        [
            'late in the evening, when it is already tomorrow in London',
            '2027-01-09T03:00:00Z',
            '2027-01-08T05:00:00.000Z',
            '2027-01-09T04:59:59.999Z',
        ],
        [
            'the day the clocks go forward',
            '2027-03-14T05:00:00Z',
            '2027-03-14T05:00:00.000Z',
            '2027-03-15T03:59:59.999Z',
        ],
        [
            'the day the clocks go back',
            '2027-11-07T04:00:00Z',
            '2027-11-07T04:00:00.000Z',
            '2027-11-08T04:59:59.999Z',
        ],
    ])('%s', (_, moment, start, end) => {
        const ms = Date.parse(moment);
        expect(iso(startOfSchoolDay(ms))).toBe(start);
        expect(iso(endOfSchoolDay(ms))).toBe(end);
        expect(endOfSchoolDay(endOfSchoolDay(ms))).toBe(endOfSchoolDay(ms));
    });
});
