import type { StoredProgress } from './progress';
import { isOld } from './progress';
import type { StoredStudent } from './family-sections';
import { SECTION_NAMES } from './family-sections';

export const FAMILY = 'family';
const YEARS_BETWEEN_REVIEWS = 2;

/** `livesWith` is asked along with `about`. */
const CHILD_SECTIONS: ReadonlyArray<string> = [
    'basics',
    'about',
    'health',
    'outdoors',
];

/**
 * The same rule as the current enrollment (`_doesStudentInfoRequireReview`):
 * two years since the last review, or since the first enrollment without one.
 */
export function isReviewDue(
    { last_reviewed_student_info_timestamp: reviewedAt }: StoredStudent,
    firstEnrolledAt: Date | undefined,
    now: Date
): boolean {
    const deadline = new Date(now);
    deadline.setFullYear(deadline.getFullYear() - YEARS_BETWEEN_REVIEWS);
    const last = reviewedAt ? new Date(reviewedAt) : firstEnrolledAt;
    return !last || last < deadline;
}

export const isSectionOf = (owner: string, section: unknown): boolean =>
    typeof section === 'string' &&
    (owner === FAMILY
        ? (SECTION_NAMES as Array<string>)
        : [...CHILD_SECTIONS, 'livesWith']
    ).includes(section);

/** What to store when these sections have been saved or confirmed. */
export const markReviewed = (
    owner: string,
    sections: Array<string>,
    now: Date
): Required<Pick<StoredProgress, 'reviewed'>> => ({
    reviewed: {
        [owner]: Object.fromEntries(
            sections.map((section) => [section, now.toISOString()])
        ),
    },
});

/** Like everything about an unfinished enrollment, it lasts 30 days. */
export const describeReviewed = (
    { reviewed = {} }: StoredProgress,
    now: Date
): Record<string, Array<string>> =>
    Object.fromEntries(
        Object.entries(reviewed).map(([owner, sections]) => [
            owner,
            Object.entries(sections)
                .filter(([, reviewedAt]) => !isOld(reviewedAt, now))
                .map(([section]) => section),
        ])
    );

/** Whether the family and these children have been gone through. */
export const isReviewed = (
    reviewed: Record<string, Array<string>>,
    dueChildIds: Array<string>
): boolean => {
    const hasAll = (owner: string, sections: ReadonlyArray<string>) =>
        sections.every((section) => reviewed[owner]?.includes(section));
    return (
        dueChildIds.length === 0 ||
        (hasAll(FAMILY, SECTION_NAMES) &&
            dueChildIds.every((id) => hasAll(id, CHILD_SECTIONS)))
    );
};
