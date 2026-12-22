import type { FamilyProgress } from '@sol/student/domain';

/** Answers are kept as text: they're unchecked, so no field can be trusted. */
export interface StoredProgress {
    going?: Array<string>;
    unfinished?: Record<string, { answers: string; savedAt: string }>;
}

const DAYS_KEPT = 30;
const LONGEST_ANSWERS = 30_000;

export const isScreenName = (screen: unknown): screen is string =>
    typeof screen === 'string' && /^[\w-]{1,100}$/.test(screen);

/** The answers as text, or nothing if they're too long to be real. */
export function packAnswers(answers: unknown): string | undefined {
    const text = JSON.stringify(answers) ?? '';
    return text && text.length <= LONGEST_ANSWERS ? text : undefined;
}

/** Unfinished answers can include health details, so old ones are dropped. */
export function expiredScreens(
    { unfinished = {} }: StoredProgress,
    now: Date
): Array<string> {
    const oldest = new Date(now.getTime() - DAYS_KEPT * 24 * 60 * 60 * 1000);
    return Object.entries(unfinished)
        .filter(([, { savedAt }]) => savedAt < oldest.toISOString())
        .map(([screen]) => screen);
}

export function describeProgress(
    stored: StoredProgress,
    childIds: Array<string>,
    now: Date
): FamilyProgress {
    const expired = expiredScreens(stored, now);
    return {
        ...(stored.going && {
            going: stored.going.filter((id) => childIds.includes(id)),
        }),
        unfinished: Object.fromEntries(
            Object.entries(stored.unfinished ?? {})
                .filter(([screen]) => !expired.includes(screen))
                .map(([screen, { answers }]) => [screen, JSON.parse(answers)])
        ),
    };
}
