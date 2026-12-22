import { SECTION_NAMES } from './family-sections';
import {
    describeReviewed,
    isReviewDue,
    isReviewed,
    isSectionOf,
    markReviewed,
} from './review';

const now = new Date('2026-12-22T12:00:00.000Z');

describe('review', () => {
    it.each([
        ['reviewed lately', '2025-12-01', '2015-01-01', false],
        ['reviewed over two years ago', '2024-12-21', '2026-01-01', true],
        ['never reviewed, enrolled lately', undefined, '2025-12-01', false],
        ['never reviewed, enrolled long ago', undefined, '2024-01-01', true],
        ['nothing to go by', undefined, undefined, true],
    ])('%s', (_, reviewedAt, enrolledAt, isDue) => {
        expect(
            isReviewDue(
                { id: 'a', last_reviewed_student_info_timestamp: reviewedAt },
                enrolledAt ? new Date(enrolledAt) : undefined,
                now
            )
        ).toBe(isDue);
    });

    it('needs the family and every section of each child who is due', () => {
        const child = ['basics', 'about', 'health', 'outdoors'];
        const family = [...SECTION_NAMES];
        expect(isReviewed({}, [])).toBe(true);
        expect(isReviewed({ family, fern: child }, ['fern'])).toBe(true);
        expect(isReviewed({ fern: child }, ['fern'])).toBe(false);
        expect(isReviewed({ family, fern: child.slice(1) }, ['fern'])).toBe(
            false
        );
        expect(isReviewed({ family, fern: child }, ['fern', 'wren'])).toBe(
            false
        );
    });

    it('forgets confirmations from an enrollment left a month ago', () => {
        const { reviewed } = markReviewed('fern', ['health'], now);
        const later = new Date('2027-02-01');
        expect(describeReviewed({ reviewed }, now)).toEqual({
            fern: ['health'],
        });
        expect(describeReviewed({ reviewed }, later)).toEqual({ fern: [] });
    });

    it('knows whose sections are whose', () => {
        expect(isSectionOf('family', 'pickup')).toBe(true);
        expect(isSectionOf('family', 'health')).toBe(false);
        expect(isSectionOf('fern', 'health')).toBe(true);
        expect(isSectionOf('fern', 'pickup')).toBe(false);
        expect(isSectionOf('fern', { a: 1 })).toBe(false);
    });
});
