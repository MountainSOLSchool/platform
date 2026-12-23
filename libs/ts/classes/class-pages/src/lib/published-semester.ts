import type { SemesterClass, SemesterClassGroup } from '@sol/classes/domain';

/** Classes must come through `_toPublicClass`; groups are sold together for less. */
export interface PublishedSemester {
    id: string;
    name: string;
    /** Whether families can enroll in it now. Past semesters keep their pages. */
    isOffered: boolean;
    classes: Array<SemesterClass>;
    groups: Array<SemesterClassGroup>;
}

/** A class can be in several groups, or both in one and on its own. */
export function classesOf({
    classes,
    groups,
}: PublishedSemester): Array<SemesterClass> {
    const all = [...classes, ...groups.flatMap((group) => group.classes)];
    return [...new Map(all.map((aClass) => [aClass.id, aClass])).values()]
        .filter(({ live }) => live)
        .sort((a, b) => a.startMs - b.startMs);
}
