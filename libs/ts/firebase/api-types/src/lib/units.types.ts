// fullUnitsAndPaths
export interface UnitSummary {
    id: string;
    name: string;
    description: string;
    category: string;
    isRepeatable: boolean;
    prereqUnitIds: Array<string>;
}

export interface PathSummary {
    id: string;
    name: string;
    description: string;
    /** The path's required units, in display order. */
    unitIds: Array<string>;
    electives: Array<{
        name: string;
        unitIds: Array<string>;
    }>;
}

export interface FullUnitsAndPathsResponse {
    paths: Array<PathSummary>;
    units: Record<string, UnitSummary>;
}

// getStudentCompletedUnits
export interface GetStudentCompletedUnitsRequest {
    /** The private link's ID, not the student's own. */
    studentId: string;
}

export interface GetStudentCompletedUnitsResponse {
    student: {
        /** The student's first name only. */
        name: string;
        /** Absent when the student has no completed units yet. */
        completed_units?: Array<string>;
    };
}

// getCompletedUnits
export interface GetCompletedUnitsRequest {
    studentId: string;
}

/** A unit that can be done again, each time for one path. */
export interface RepeatableCompletion {
    unitId: string;
    recordedDate: string;
    /** The path's name, not its ID. */
    appliedToPath?: string;
}

export interface GetCompletedUnitsResponse {
    completedUnits: Array<
        | { type: 'regular'; unitId: string }
        | ({ type: 'repeatable' } & RepeatableCompletion)
    >;
    unitLinkId?: string;
}

// allCompletedUnits
export interface AllCompletedUnitsResponse {
    /** Only students who have completed something. */
    students: Array<{ studentId: string; unitIds: Array<string> }>;
}

// updateCompletedUnits
/** Replaces everything the student has completed. */
export interface UpdateCompletedUnitsRequest {
    studentId: string;
    completedUnitIds: Array<string>;
    repeatableCompletions: Array<RepeatableCompletion>;
}

// changeCompletedUnits
/** Units to add to one student, and to take away. */
export interface CompletedUnitsChange {
    studentId: string;
    add: Array<string>;
    remove: Array<string>;
}

export interface ChangeCompletedUnitsRequest {
    /** Can only be empty along with `markedClass`: nobody else learned any. */
    changes: Array<CompletedUnitsChange>;
    /** Says whether staff are done marking a class's units, along with the changes. */
    markedClass?: { semesterId: string; classId: string; isMarked: boolean };
}

export interface ChangeCompletedUnitsResponse {
    /** What changed: a unit a student already had isn't in `add`. */
    applied: Array<CompletedUnitsChange>;
}

// setClassUnits
/** For a class with no units yet. */
export interface SetClassUnitsRequest {
    semesterId: string;
    classId: string;
    /** Empty when it taught none. */
    unitIds: Array<string>;
}

// setUnitsNotLearned
/** The student was in classes that taught a unit, and didn't learn it. */
export interface SetUnitsNotLearnedRequest {
    studentId: string;
    unitId: string;
    classes: Array<{ semesterId: string; classId: string }>;
    /** False takes it back. */
    isNotLearned: boolean;
}

// unitPlan
export interface UnitPlanRequest {
    change?: { semesterId: string; unitId: string; isPlanned: boolean };
}

export interface UnitPlanResponse {
    /** Unit IDs by semester ID. Read it with `plannedUnits`, which repeats it. */
    plan: Record<string, ReadonlyArray<string>>;
}
