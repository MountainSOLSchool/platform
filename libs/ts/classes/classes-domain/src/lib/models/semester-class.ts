export interface SemesterClass {
    title: string;
    startMs: number;
    endMs: number;
    registrationEndMs: number;
    id: string;
    classType: string;
    gradeRangeStart: number;
    gradeRangeEnd: number;
    description: string;
    cost: number;
    paymentRange?: {
        lowest: number;
        highest: number;
    };
    location: string;
    instructors: Array<{
        firstName: string;
        lastName: string;
    }>;
    dailyTimes: string;
    weekday: string;
    thumbnailUrl?: string;
    enrolledCount: number;
    live: boolean;
    pausedForEnrollment: boolean;
    /** Left out of public answers; see `_toPublicClass`. */
    studentIds?: Array<string>;
    semesterId: string;
    forInformationOnly: boolean;
    unitIds?: Array<string>;
    additionalOptions?: Array<{
        id: string;
        description: string;
        cost: number;
        studentsIds?: Array<string>;
    }>;
}
