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

/** What a teacher said, written down by staff. */
export interface TeachingAnswer {
    /** By unit ID. Units they haven't said anything about aren't here. */
    replies: Record<string, TeachingReply>;
    days: Array<TeachingDay>;
    /** Something else they'd love to teach. */
    idea: string;
}

// askTeachers
export interface AskTeachersRequest {
    semesterId: string;
    /** Unit IDs. Replaces what teachers are asked about. */
    units?: Array<string>;
    /** Replaces one teacher's answer. An empty one removes it. */
    said?: { teacherId: string; answer: TeachingAnswer };
}

export interface AskTeachersResponse {
    /** Unit IDs. Empty until staff have chosen some. */
    units: Array<string>;
    teachers: Array<{
        id: string;
        firstName: string;
        lastName: string;
        answer?: TeachingAnswer;
    }>;
}
