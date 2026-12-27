import { schoolDay } from './school-day.utility';

const DAYS_TO_PAY = 14;
const DAY_MS = 86_400_000;

/** In two weeks, or on the first day of class if that comes sooner. */
export function checkDueOn(
    classStarts: Array<number>,
    now = Date.now()
): string {
    const today = schoolDay(now);
    return [
        schoolDay(now + DAYS_TO_PAY * DAY_MS),
        // A class that's under way has no first day left to pay by.
        ...classStarts.map(schoolDay).filter((day) => day >= today),
    ].sort()[0];
}
