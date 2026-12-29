export const TEACHING_REPLIES = ['yes', 'maybe', 'no'] as const;
export type TeachingReply = (typeof TEACHING_REPLIES)[number];

export const TEACHING_DAYS = [
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
    'Sat',
] as const;
export type TeachingDay = (typeof TEACHING_DAYS)[number];

export const LONGEST_TEACHING_IDEA = 500;

/** Counts only: teachers never see which students. */
export interface AskedUnit {
    unitId: string;
    /** Students who still need it. */
    helps: number;
    /** How many of those are close to finishing a path. */
    close: number;
}

export interface TeachingAnswer {
    /** By unit ID. Units they skipped aren't here. */
    replies: Record<string, TeachingReply>;
    days: Array<TeachingDay>;
    /** Something else they'd love to teach. */
    idea: string;
}

// askTeachers
export interface AskTeachersRequest {
    semesterId: string;
    /** Replaces what teachers are asked about. */
    units?: Array<AskedUnit>;
}

export interface AskTeachersResponse {
    /** Empty until staff have asked. */
    units: Array<AskedUnit>;
    /** Empty until staff have asked. */
    teachers: Array<{
        id: string;
        firstName: string;
        lastName: string;
        /** Opens their page at `/teach/:linkId`. */
        linkId: string;
        answer?: TeachingAnswer;
    }>;
}

// teacherAnswer
export interface TeacherAnswerRequest {
    linkId: string;
    /** Replaces their answer. */
    answer?: TeachingAnswer;
}

export interface TeacherAnswerResponse {
    firstName: string;
    semesterId: string;
    units: Array<AskedUnit>;
    answer?: TeachingAnswer;
}
