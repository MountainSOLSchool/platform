import type {
    AlsoUpdate,
    ChildDetails,
    Family,
    FamilyChild,
    FamilyProblem,
    FamilyProgress,
} from '@sol/student/domain';

export interface GetFamilyResponse {
    /** Only the sections that have been filled in. */
    family: Partial<Family>;
    /** Enrolled before, then added but not enrolled yet. */
    children: Array<FamilyChild>;
    progress: FamilyProgress;
}

/** Nothing was saved. Fields look like `guardians.0.phone`. */
export interface RefusedAnswers {
    problems: Array<FamilyProblem>;
}

export interface SaveFamilyRequest {
    /** Whole sections; the ones left out don't change. */
    changes: Partial<Family>;
    /**
     * By section, children to update even though theirs is different from the
     * family's. Without this they keep their own.
     */
    alsoUpdate?: AlsoUpdate;
    /** The screen these came from: forgets its unfinished answers. */
    screen?: string;
}

export type SaveFamilyResponse = GetFamilyResponse | RefusedAnswers;

export interface SaveChildRequest {
    /** Leave out to add a child, who is then going. */
    childId?: string;
    /** Whole sections; the ones left out don't change. */
    changes: Partial<ChildDetails>;
    screen?: string;
}

export type SaveChildResponse = GetFamilyResponse | RefusedAnswers;

export interface RemoveChildRequest {
    childId: string;
}

export interface SaveFamilyProgressRequest {
    going?: Array<string>;
    /** Leave out the answers to forget them. */
    unfinished?: { screen: string; answers?: unknown };
}
