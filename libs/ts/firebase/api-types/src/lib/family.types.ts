import type { AlsoUpdate, Family, FamilyChild } from '@sol/student/domain';

export interface GetFamilyResponse {
    /** Only the sections that have been filled in. */
    family: Partial<Family>;
    children: Array<FamilyChild>;
}

export interface SaveFamilyRequest {
    /** Whole sections; the ones left out don't change. */
    changes: Partial<Family>;
    /**
     * By section, children to update even though theirs is different from the
     * family's. Without this they keep their own.
     */
    alsoUpdate?: AlsoUpdate;
}

export type SaveFamilyResponse =
    | GetFamilyResponse
    | {
          /** Nothing was saved. Fields look like `guardians.0.phone`. */
          problems: Array<{ field: string; message: string }>;
      };
