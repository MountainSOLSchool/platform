import type {
    AlsoUpdate,
    ChildDetails,
    Family,
    FamilyChild,
    FamilyProblem,
    FamilyProgress,
    PermissionDocument,
    PermissionVersion,
    PermissionWording,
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
    /** Sections the parent was shown, when others change along with them. */
    shown?: Array<string>;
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
    /** Which children take which class. Replaces what was saved. */
    taking?: Record<string, Array<string>>;
    /** Sections the parent says are still right. The family's without a child. */
    confirmed?: { childId?: string; sections: Array<string> };
    /** Leave out the answers to forget them. */
    unfinished?: { screen: string; answers?: unknown };
}

export interface GetPermissionsResponse {
    permissions: Array<PermissionDocument>;
    /** Until they're approved, summaries are empty and can't be written. */
    areSummariesApproved: boolean;
}

export interface SignPermissionsRequest {
    name: string;
    childIds: Array<string>;
    /** What was on the page. Refused if there's newer wording. */
    permissions: Array<PermissionVersion>;
}

export type SignPermissionsResponse = GetFamilyResponse | RefusedAnswers;

export interface PublishPermissionRequest {
    /** The version that was being edited. */
    replaces: PermissionVersion;
    wording: PermissionWording;
}

export type PublishPermissionResponse =
    { published: PermissionDocument } | RefusedAnswers;

export interface GetNewEnrollmentStatusResponse {
    isOpen: boolean;
}

export const LONGEST_ENROLLMENT_COMMENT = 1000;

export interface SendEnrollmentCommentRequest {
    /** 1 is very hard, 7 is very easy. */
    score: number;
    comment: string;
}

export interface SendEnrollmentCommentResponse {
    /** False once they've sent a few in one day. */
    isSent: boolean;
}
