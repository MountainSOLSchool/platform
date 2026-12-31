import { meetingDays } from './meeting-days';

it.each([
    ['Tu', [2]],
    ['Monday', [1]],
    ['Thursdays', [4]],
    ['Tu, Th', [2, 4]],
    ['Tuesday and Thursday', [2, 4]],
    ['M-F', [1, 2, 3, 4, 5]],
    ['Tu–Th', [2, 3, 4]],
    ['Monday to Wednesday', [1, 2, 3]],
    ['F-Su', [0, 5, 6]],
    ['Every Day', [0, 1, 2, 3, 4, 5, 6]],
    ['Weekends', [0, 6]],
    ['', undefined],
    [undefined, undefined],
    ['Every other Tuesday', undefined],
])('reads %s as %j', (weekday, expected) => {
    expect(meetingDays(weekday)).toEqual(expected);
});
