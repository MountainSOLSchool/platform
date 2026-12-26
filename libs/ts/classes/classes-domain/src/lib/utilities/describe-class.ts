import type { SemesterClass } from '../models/semester-class';

const DAYS = [
    ['su', 'Sundays'],
    ['m', 'Mondays'],
    ['tu', 'Tuesdays'],
    ['w', 'Wednesdays'],
    ['th', 'Thursdays'],
    ['f', 'Fridays'],
    ['sa', 'Saturdays'],
] as const;

const dayIndex = (text: string): number => {
    const day = text.trim().toLowerCase();
    return DAYS.findIndex(
        ([code, name]) =>
            day === code ||
            (day.length > 2 && name.toLowerCase().startsWith(day))
    );
};

/** "W" to "Wednesdays", "Tu, Th" to "Tuesdays and Thursdays", "M-F" as a range. */
export function describeDays(weekday: string | undefined): string {
    const text = (weekday ?? '').trim();
    const range = text.split('-').map(dayIndex);
    if (range.length === 2 && range.every((index) => index >= 0)) {
        return range.map((index) => DAYS[index][1].slice(0, -1)).join(' to ');
    }
    const days = text.split(',').map(dayIndex);
    return days.every((index) => index >= 0)
        ? days.map((index) => DAYS[index][1]).join(' and ')
        : text;
}

export const describeWhen = ({
    weekday,
    dailyTimes,
}: Pick<SemesterClass, 'weekday' | 'dailyTimes'>): string =>
    [describeDays(weekday), dailyTimes].filter(Boolean).join(', ');

const dateFormat = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'America/New_York',
        ...options,
    });
const shortDate = dateFormat({});
const fullDate = dateFormat({ year: 'numeric' });

export function describeDates({
    startMs,
    endMs,
}: Pick<SemesterClass, 'startMs' | 'endMs'>): string {
    if (!startMs) return '';
    const [start, end] = [startMs, endMs || startMs].map((ms) => ({
        short: shortDate.format(ms),
        full: fullDate.format(ms),
    }));
    if (start.full === end.full) return start.short;
    return start.full.slice(-4) === end.full.slice(-4)
        ? `${start.short} to ${end.short}`
        : `${start.full} to ${end.full}`;
}

export const describeGrade = (grade: number): string =>
    grade <= 0 ? 'K' : String(grade);

export function describeGrades({
    gradeRangeStart,
    gradeRangeEnd,
}: Pick<SemesterClass, 'gradeRangeStart' | 'gradeRangeEnd'>): string {
    if (!gradeRangeEnd) return 'All ages';
    const [start, end] = [gradeRangeStart, gradeRangeEnd].map(describeGrade);
    return start === end ? `Grade ${start}` : `Grades ${start} to ${end}`;
}

export const money = (amount: number): string =>
    new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    }).format(amount);

export function describePrice({
    cost,
    paymentRange,
}: Pick<SemesterClass, 'cost' | 'paymentRange'>): string {
    if (paymentRange) {
        return `${money(paymentRange.lowest)} to ${money(paymentRange.highest)}`;
    }
    return cost > 0 ? money(cost) : 'Free';
}
