import type { DraftChange, SemesterDrafts } from '@sol/classes/domain';

export const MOST_DRAFTS = 10;
export const MOST_DRAFT_CLASSES = 40;
export const LONGEST_DRAFT_TEXT = 100;

// semesterDrafts
export interface SemesterDraftsRequest {
    /** Which semesters to send back. */
    semesterIds: Array<string>;
    change?: DraftChange & { semesterId: string };
}

export interface SemesterDraftsResponse {
    /** By semester ID, with every semester asked for. */
    semesters: Record<string, SemesterDrafts>;
}
