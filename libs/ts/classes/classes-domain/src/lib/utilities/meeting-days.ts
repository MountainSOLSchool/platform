const DAYS = ['su', 'm', 'tu', 'w', 'th', 'f', 'sa'];
const NAMES = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
];
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const PHRASES: Record<string, Array<number>> = {
    'every day': EVERY_DAY,
    daily: EVERY_DAY,
    weekdays: [1, 2, 3, 4, 5],
    weekends: [0, 6],
};

const dayIndex = (text: string): number => {
    const day = text.trim().replace(/\.$/, '');
    const code = DAYS.indexOf(day);
    if (code >= 0) return code;
    const name = day.replace(/s$/, '');
    return name.length > 2
        ? NAMES.findIndex((full) => full.startsWith(name))
        : -1;
};

/**
 * The days a class meets, Sunday being 0, from what staff picked or typed:
 * "Tu, Th", "M-F", "Weekends". Undefined if any part of it can't be read.
 */
export function meetingDays(
    weekday: string | undefined
): Array<number> | undefined {
    const text = (weekday ?? '').trim().toLowerCase();
    if (!text) return undefined;
    if (PHRASES[text]) return PHRASES[text];

    const range = text.split(/\s*(?:[-–]|\bto\b)\s*/).map(dayIndex);
    if (range.length === 2 && range.every((index) => index >= 0)) {
        const [first, last] = range;
        const length = ((last - first + 7) % 7) + 1;
        return Array.from({ length }, (_, i) => (first + i) % 7).sort();
    }
    const days = text
        .split(/\s*(?:,|&|\/|\band\b|\s)\s*/)
        .filter(Boolean)
        .map(dayIndex);
    return days.length && days.every((index) => index >= 0)
        ? [...new Set(days)].sort()
        : undefined;
}
