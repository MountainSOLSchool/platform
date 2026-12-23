import type { ChildAnswers, PermissionVersion } from '@sol/student/domain';
import { createHash } from 'node:crypto';
import { isCurrentWording } from './progress';

/**
 * `families/{uid}/signed/{childId}`: the signature a child was last enrolled
 * with. Signing covers a semester, so adding a class to it needs no new one
 * while the wording and what the parent vouched for are the same.
 */
export interface EarlierSignature {
    signedAt: string;
    permissions: Array<PermissionVersion>;
    fingerprint: string;
    semesterIds: Array<string>;
}

/**
 * Stands for the name and health details a signature vouches for, without
 * keeping another copy of them.
 */
export const fingerprintOf = ({ basics, health }: ChildAnswers): string =>
    createHash('sha256')
        .update(JSON.stringify(plain({ basics, health })))
        .digest('hex');

/** Blank or missing is the same answer, and Firestore reorders fields. */
function plain(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(plain);
    if (!value || typeof value !== 'object') return value;
    return Object.entries(value)
        .filter(
            ([, field]) => field !== undefined && field !== null && field !== ''
        )
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([name, field]) => [name, plain(field)]);
}

export const semestersStillSigned = (
    earlier: EarlierSignature | undefined,
    details: ChildAnswers,
    currentWording: Array<PermissionVersion>
): Array<string> =>
    earlier &&
    isCurrentWording(earlier.permissions, currentWording) &&
    earlier.fingerprint === fingerprintOf(details)
        ? earlier.semesterIds
        : [];
