import {
    describeDates,
    describeDays,
    describeGrades,
    describePrice,
} from './describe-class';

it.each([
    ['W', 'Wednesdays'],
    ['Monday', 'Mondays'],
    ['Tu, Th', 'Tuesdays and Thursdays'],
    ['M-F', 'Monday to Friday'],
    ['Weekends', 'Weekends'],
    ['', ''],
    [undefined, ''],
])('describes days %s as %s', (weekday, expected) => {
    expect(describeDays(weekday)).toBe(expected);
});

it('describes dates in Mountain SOL time', () => {
    const startMs = Date.parse('2027-01-04T05:00:00Z');
    expect(
        describeDates({ startMs, endMs: Date.parse('2027-03-06T04:59:00Z') })
    ).toBe('Jan 4 to Mar 5');
    expect(describeDates({ startMs, endMs: startMs })).toBe('Jan 4');
    expect(
        describeDates({ startMs, endMs: Date.parse('2028-01-04T17:00:00Z') })
    ).toBe('Jan 4, 2027 to Jan 4, 2028');
});

it('describes grades', () => {
    expect(describeGrades({ gradeRangeStart: 0, gradeRangeEnd: 2 })).toBe(
        'Grades K to 2'
    );
    expect(describeGrades({ gradeRangeStart: 4, gradeRangeEnd: 4 })).toBe(
        'Grade 4'
    );
});

it('describes prices', () => {
    expect(describePrice({ cost: 120 })).toBe('$120');
    expect(describePrice({ cost: 0 })).toBe('Free');
    expect(
        describePrice({ cost: 90, paymentRange: { lowest: 60, highest: 140 } })
    ).toBe('$60 to $140');
});
