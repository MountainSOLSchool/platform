const HOUR_MS = 3_600_000;

/** `yyyy-mm-dd` where the school is. */
export const schoolDay = (ms: number): string =>
    new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

/** Midnight at school as that day begins. */
export function startOfSchoolDay(ms: number): number {
    const day = schoolDay(ms);
    const midnightInSummer = Date.parse(`${day}T04:00:00Z`);
    return schoolDay(midnightInSummer) === day
        ? midnightInSummer
        : midnightInSummer + HOUR_MS;
}

/**
 * The last millisecond of that day at school. Staff pick an end date as a day,
 * which is saved as the moment it begins, and expect the whole day to count.
 */
export function endOfSchoolDay(ms: number): number {
    // 26 hours on is always the next day, even when the clocks go back.
    return startOfSchoolDay(startOfSchoolDay(ms) + 26 * HOUR_MS) - 1;
}
