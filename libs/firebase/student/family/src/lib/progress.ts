import type {
    FamilyProgress,
    FamilySignature,
    PermissionVersion,
} from '@sol/student/domain';
import { describeReviewed } from './review';

/** Answers are kept as text: they're unchecked, so no field can be trusted. */
export interface StoredProgress {
    going?: Array<string>;
    taking?: Record<string, Array<string>>;
    /** When each section was saved or confirmed, by owner. See `review.ts`. */
    reviewed?: Record<string, Record<string, string>>;
    /** A payment that hasn't been answered. Only one at a time. */
    paying?: { checkoutId: string; startedAt: string };
    unfinished?: Record<string, { answers: string; savedAt: string }>;
    signature?: FamilySignature & { permissions: Array<PermissionVersion> };
}

const DAYS_KEPT = 30;
const LONGEST_ANSWERS = 30_000;

export const isOld = (time: string, now: Date): boolean =>
    new Date(time).getTime() < now.getTime() - DAYS_KEPT * 24 * 60 * 60 * 1000;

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
    return Object.entries(unfinished)
        .filter(([, { savedAt }]) => isOld(savedAt, now))
        .map(([screen]) => screen);
}

/** Whether these are exactly the permissions to sign today. */
export const isCurrentWording = (
    signed: Array<PermissionVersion>,
    current: Array<PermissionVersion>
): boolean =>
    signed.length === current.length &&
    current.every(({ id, version }) =>
        signed.some((other) => other.id === id && other.version === version)
    );

export function describeProgress(
    stored: StoredProgress,
    childIds: Array<string>,
    now: Date,
    currentWording: Array<PermissionVersion> = []
): FamilyProgress {
    const expired = expiredScreens(stored, now);
    const { signature } = stored;
    return {
        ...(stored.going && {
            going: stored.going.filter((id) => childIds.includes(id)),
        }),
        reviewed: describeReviewed(stored, now),
        taking: Object.fromEntries(
            Object.entries(stored.taking ?? {}).map(([classId, ids]) => [
                classId,
                ids.filter((id) => childIds.includes(id)),
            ])
        ),
        unfinished: Object.fromEntries(
            Object.entries(stored.unfinished ?? {})
                .filter(([screen]) => !expired.includes(screen))
                .map(([screen, { answers }]) => [screen, JSON.parse(answers)])
        ),
        ...(signature &&
            !isOld(signature.signedAt, now) &&
            isCurrentWording(signature.permissions, currentWording) && {
                signature: {
                    name: signature.name,
                    signedAt: signature.signedAt,
                    childIds: signature.childIds,
                },
            }),
    };
}
