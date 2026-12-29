import type { SemesterClass } from '../models/semester-class';

const KINDERGARTEN_AGE = 5;
/** Anyone younger on the day of a class has a mistyped birth date. */
const YOUNGEST = 3;

export interface GradeRange {
    lowest: number;
    highest: number;
}

/**
 * The grades a child could be in on a day, both `yyyy-mm-dd`. Families give a
 * birth date and never a grade. It's a range because:
 * - West Virginia's cutoff for starting school moved from September 1 to July 1.
 * - In summer, "grade 3" can mean finishing it or starting it.
 */
export function possibleGrades(
    birthDay: string,
    day: string
): GradeRange | undefined {
    const [birthYear, year] = [birthDay, day].map((d) => Number(d.slice(0, 4)));
    const [birthday, monthAndDay] = [birthDay, day].map((d) => d.slice(5));
    const age = year - birthYear - (birthday > monthAndDay ? 1 : 0);
    if (!(age >= YOUNGEST)) return undefined;

    const gradeFrom = (schoolYear: number, cutoff: string) =>
        schoolYear - birthYear - KINDERGARTEN_AGE - (birthday < cutoff ? 0 : 1);
    const isBeforeFall = monthAndDay < '08-15';
    const isSummer = isBeforeFall && monthAndDay >= '06-01';
    return {
        lowest: gradeFrom(isBeforeFall ? year - 1 : year, '07-01'),
        highest: gradeFrom(
            isBeforeFall && !isSummer ? year - 1 : year,
            '09-01'
        ),
    };
}

/** `undefined` when the grade isn't known and the class isn't for everyone. */
export function fitsGrades(
    grades: GradeRange | undefined,
    {
        gradeRangeStart,
        gradeRangeEnd,
    }: Pick<SemesterClass, 'gradeRangeStart' | 'gradeRangeEnd'>
): boolean | undefined {
    if (!gradeRangeEnd) return true;
    return (
        grades &&
        grades.highest >= gradeRangeStart &&
        grades.lowest <= gradeRangeEnd
    );
}
