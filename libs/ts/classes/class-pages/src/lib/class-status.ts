import type { SemesterClass } from '@sol/classes/domain';

export type ClassStatus = 'open' | 'full' | 'askUs' | 'closed' | 'over';

const easternDay = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

/** 2027-01-04, or undefined for a class without a date yet. */
export const toEasternDay = (ms: number): string | undefined =>
    ms ? easternDay.format(ms) : undefined;

export function classStatus(
    aClass: SemesterClass,
    isOffered: boolean,
    now: number
): ClassStatus {
    const lastDay = toEasternDay(aClass.endMs || aClass.startMs);
    if (lastDay && lastDay < easternDay.format(now)) return 'over';
    if (!isOffered || aClass.registrationEndMs < now) return 'closed';
    if (aClass.forInformationOnly) return 'askUs';
    return aClass.pausedForEnrollment ? 'full' : 'open';
}
