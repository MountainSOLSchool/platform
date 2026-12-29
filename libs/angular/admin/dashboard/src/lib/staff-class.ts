import { meetingDays, schoolDay } from '@sol/classes/domain';

/** What the dashboard reads from `getClassesForAdmin`. */
export interface StaffClassAnswer {
    id: string;
    name: string;
    description: string;
    gradeRangeStart: number;
    gradeRangeEnd: number;
    location: string;
    instructors: Array<{ firstName: string }>;
    weekday: string;
    dailyTimes: string;
    startDate: string;
    endDate: string;
    registrationEndDate: string;
    minStudentSize: number;
    maxStudentSize: number;
    enrolledCount: number;
    live: boolean;
    pausedForEnrollment: boolean;
    forInformationOnly: boolean;
    unitsToMark: number;
    unitsMarkedOn?: string;
}

/** Days are `yyyy-mm-dd` at school, or empty if staff left them out. */
export interface StaffClass extends StaffClassAnswer {
    semesterId: string;
    firstDay: string;
    lastDay: string;
    signUpsClose: string;
}

const dayOf = (date: string) => (date ? schoolDay(Date.parse(date)) : '');

export function toStaffClass(
    answer: StaffClassAnswer,
    semesterId: string
): StaffClass {
    const firstDay = dayOf(answer.startDate);
    return {
        ...answer,
        semesterId,
        firstDay,
        lastDay: dayOf(answer.endDate) || firstDay,
        signUpsClose: dayOf(answer.registrationEndDate),
    };
}

export const addDays = (day: string, count: number): string =>
    new Date(Date.parse(`${day}T12:00:00Z`) + count * 86_400_000)
        .toISOString()
        .slice(0, 10);

/** For showing a `yyyy-mm-dd` without it slipping into another time zone. */
export const formatDay = (
    day: string,
    options: Intl.DateTimeFormatOptions
): string =>
    new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', {
        timeZone: 'UTC',
        ...options,
    });

export const shortDay = (day: string): string =>
    formatDay(day, { month: 'short', day: 'numeric' });

/** One taken down after children signed up still has to be taught. */
export const isTaught = ({
    live,
    enrolledCount,
    forInformationOnly,
}: StaffClass): boolean => !forInformationOnly && (live || enrolledCount > 0);

export function meetsOn(
    { firstDay, lastDay, weekday }: StaffClass,
    day: string
): boolean {
    if (!firstDay || day < firstDay || day > lastDay) return false;
    return (
        firstDay === lastDay ||
        !!meetingDays(weekday)?.includes(
            new Date(`${day}T12:00:00Z`).getUTCDay()
        )
    );
}

/**
 * Staff give every class the semester's first day, often a Monday, so a
 * Wednesday class starts two days later. The date itself if its days can't be
 * read.
 */
export function firstMeeting(c: StaffClass): string {
    if (!c.firstDay) return '';
    return (
        [0, 1, 2, 3, 4, 5, 6]
            .map((count) => addDays(c.firstDay, count))
            .find((day) => meetsOn(c, day)) ?? c.firstDay
    );
}

const FEW_SIGN_UPS_DAYS = 21;

export const isFallOrSpring = (day: string): boolean => {
    const monthAndDay = day.slice(5);
    return (
        (monthAndDay >= '02-15' && monthAndDay < '06-01') ||
        (monthAndDay >= '08-15' && monthAndDay < '12-01')
    );
};

export const isBelowMinimum = (c: StaffClass): boolean =>
    c.live && !c.forInformationOnly && c.enrolledCount < c.minStudentSize;

const isShortAndSoon = (c: StaffClass, today: string): boolean => {
    const start = firstMeeting(c);
    return (
        isBelowMinimum(c) &&
        start > today &&
        start <= addDays(today, FEW_SIGN_UPS_DAYS)
    );
};

/** Not fall or spring, when nearly every class is short until the last week. */
export const hasFewSignUps = (c: StaffClass, today: string): boolean =>
    isShortAndSoon(c, today) && !isFallOrSpring(firstMeeting(c));

export const takesSignUps = (c: StaffClass, today: string): boolean =>
    c.live &&
    !c.pausedForEnrollment &&
    (!c.signUpsClose || c.signUpsClose >= today);

/** Takes sign-ups, has room, and hasn't started. */
export const isOpenToFamilies = (c: StaffClass, today: string): boolean =>
    takesSignUps(c, today) &&
    !c.forInformationOnly &&
    firstMeeting(c) > today &&
    (!c.maxStudentSize || c.enrolledCount < c.maxStudentSize);

/** The ones worth inviting families to, in any season. */
export const needsFamilies = (c: StaffClass, today: string): boolean =>
    isShortAndSoon(c, today) && takesSignUps(c, today);

/** Nobody could tell from what staff typed which days it meets. */
export const hasUnclearDays = ({
    firstDay,
    lastDay,
    weekday,
}: StaffClass): boolean =>
    !firstDay || (firstDay !== lastDay && !meetingDays(weekday));

export interface ClassTimes {
    start: string;
    end: string;
    /** Minutes after midnight, for sorting. Unreadable times come last. */
    order: number;
}

const TIME = /(\d{1,2})(?::(\d{2}))?\s*([ap])?/i;

/** "4-5:30pm" starts in the afternoon too, though it only says so once. */
export function classTimes(dailyTimes: string): ClassTimes {
    const [start = '', end = ''] = dailyTimes
        .split(/\s*(?:[-–]|\bto\b)\s*/)
        .map((time) => time.trim());
    const match = TIME.exec(start);
    if (!match) return { start: dailyTimes, end: '', order: Infinity };
    const half = (match[3] ?? TIME.exec(end)?.[3] ?? 'a').toLowerCase();
    const hour = (Number(match[1]) % 12) + (half === 'p' ? 12 : 0);
    return { start, end, order: hour * 60 + Number(match[2] ?? 0) };
}
