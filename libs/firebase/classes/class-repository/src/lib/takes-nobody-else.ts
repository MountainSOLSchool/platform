/** Staff paused it, or every spot is taken. */
export const takesNobodyElse = ({
    paused_for_enrollment: isPaused,
    max_student_size: spots,
    students,
}: {
    paused_for_enrollment?: boolean;
    max_student_size?: number;
    students?: Array<unknown>;
}): boolean => !!isPaused || (!!spots && (students?.length ?? 0) >= spots);
