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

/** Longer than a draft's own text, since it can be the names of several units. */
export const LONGEST_CLASS_NAME = 300;

// makeDraftClasses
export interface MakeDraftClassesRequest {
    semesterId: string;
    /** The draft staff are going with. */
    draftId: string;
    /** Classes in it to make, by the names staff saw. */
    classes: Array<{ id: string; name: string }>;
}

export interface MakeDraftClassesResponse {
    /** The semester's drafts, now saying which classes were made. */
    semester: SemesterDrafts;
}
