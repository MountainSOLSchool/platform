import { makeClass } from './make-class.test-helper';
import {
    classTimes,
    firstMeeting,
    hasUnclearDays,
    meetsOn,
    toStaffClass,
} from './staff-class';

describe('meetsOn', () => {
    it('follows the weekday, from the first day to the last', () => {
        const c = makeClass();
        expect(meetsOn(c, '2027-02-09')).toBe(true);
        expect(meetsOn(c, '2027-02-10')).toBe(false);
        expect(meetsOn(c, '2027-01-12')).toBe(true);
        expect(meetsOn(c, '2027-03-30')).toBe(true);
        expect(meetsOn(c, '2027-01-05')).toBe(false);
        expect(meetsOn(c, '2027-04-06')).toBe(false);
    });

    it('goes by the date of a one-day class, whatever its weekday says', () => {
        const c = makeClass({
            firstDay: '2027-02-27',
            lastDay: '2027-02-27',
            weekday: '',
        });
        expect(meetsOn(c, '2027-02-27')).toBe(true);
        expect(hasUnclearDays(c)).toBe(false);
    });
});

describe('firstMeeting', () => {
    const monday = { firstDay: '2027-01-04' };

    it('is the first of its days from the start date on', () => {
        const starts = (weekday: string) =>
            firstMeeting(makeClass({ ...monday, weekday }));
        expect(starts('W')).toBe('2027-01-06');
        expect(starts('Th, Tu')).toBe('2027-01-05');
        expect(starts('M')).toBe('2027-01-04');
        expect(starts('Su')).toBe('2027-01-10');
    });

    it('is the start date when the days say nothing better', () => {
        const starts = (change: Parameters<typeof makeClass>[0]) =>
            firstMeeting(makeClass({ ...monday, ...change }));
        expect(starts({ weekday: 'First Tuesdays' })).toBe('2027-01-04');
        expect(starts({ weekday: 'F', lastDay: '2027-01-05' })).toBe(
            '2027-01-04'
        );
        expect(starts({ firstDay: '', lastDay: '' })).toBe('');
    });
});

it('knows when it cannot tell which days a class meets', () => {
    expect(hasUnclearDays(makeClass())).toBe(false);
    expect(hasUnclearDays(makeClass({ weekday: 'First Tuesdays' }))).toBe(true);
    expect(hasUnclearDays(makeClass({ firstDay: '', lastDay: '' }))).toBe(true);
});

it.each([
    ['10am-1pm', '10am', '1pm', 600],
    ['9:30 AM - 12:00 PM', '9:30 AM', '12:00 PM', 570],
    ['4-5:30pm', '4', '5:30pm', 960],
    ['12pm to 2pm', '12pm', '2pm', 720],
    ['Dusk', 'Dusk', '', Infinity],
    ['', '', '', Infinity],
])('reads the times %s', (text, start, end, order) => {
    expect(classTimes(text)).toEqual({ start, end, order });
});

it('reads saved dates as days at school', () => {
    expect(
        toStaffClass(
            makeClass({
                startDate: '2027-01-12T05:00:00.000Z',
                endDate: '2027-03-31T03:59:00.000Z',
            }),
            'winter2027'
        )
    ).toMatchObject({
        firstDay: '2027-01-12',
        lastDay: '2027-03-30',
        signUpsClose: '',
    });
});
