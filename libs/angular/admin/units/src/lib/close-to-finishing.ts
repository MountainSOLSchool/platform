import { pathTitle } from '@sol/angular/units';
import {
    missingFirst,
    pathProgress,
    type SemesterClass,
} from '@sol/classes/domain';
import type { FullUnitsAndPathsResponse } from '@sol/ts/firebase/api-types';

const FIRST_PATH = 'Ranger';
const SEMESTERS_IN_A_YEAR = 4;

export interface CloseStudent {
    id: string;
    name: string;
    left: number;
    /** The other paths open after Ranger. */
    isRangerUnfinished: boolean;
    /** `note` names a class that would teach it. */
    needs: Array<{ name: string; note?: string }>;
}

export interface ClassWithStudents {
    title: string;
    endMs: number;
    studentIds?: Array<string>;
    unitIds?: Array<string>;
}

export interface ClosePath {
    id: string;
    title: string;
    students: Array<CloseStudent>;
}

/** Students with only a few units left, by path, closest first. */
export function closeToFinishing({
    curriculum: { paths, units },
    students,
    learned,
    openClasses,
    currentClasses,
    within,
}: {
    curriculum: FullUnitsAndPathsResponse;
    students: ReadonlyArray<{ id: string; name: string }>;
    learned: ReadonlyMap<string, ReadonlySet<string>>;
    openClasses: ReadonlyMap<string, SemesterClass>;
    /** Any that haven't ended, to see who is already signed up. */
    currentClasses: ReadonlyArray<ClassWithStudents>;
    within: number;
}): Array<ClosePath> {
    const ranger = paths.find(({ name }) => name === FIRST_PATH);
    const noteOn = (
        studentId: string,
        unitIds: Array<string>,
        isReady: boolean
    ): string | undefined => {
        const joined = currentClasses.find(
            (aClass) =>
                aClass.studentIds?.includes(studentId) &&
                aClass.unitIds?.some((id) => unitIds.includes(id))
        );
        if (joined) return `Signed up for ${joined.title}`;
        const open =
            isReady && unitIds.map((id) => openClasses.get(id)).find(Boolean);
        return open ? `Open now: ${open.title}` : undefined;
    };

    return paths
        .map((path) => ({
            id: path.id,
            title: pathTitle(path.name),
            isFirst: path === ranger,
            students: students
                .flatMap(({ id, name }): Array<CloseStudent> => {
                    const has = learned.get(id);
                    if (!has) return [];
                    const { left, unitIds, choices } = pathProgress(
                        path,
                        has,
                        units
                    );
                    if (!left || left > within) return [];
                    return [
                        {
                            id,
                            name,
                            left,
                            isRangerUnfinished:
                                !!ranger &&
                                path !== ranger &&
                                pathProgress(ranger, has, units).left > 0,
                            needs: [
                                ...unitIds.map((unitId) => ({
                                    name: units[unitId].name,
                                    note: noteOn(
                                        id,
                                        [unitId],
                                        !missingFirst(units[unitId], has, units)
                                            .length
                                    ),
                                })),
                                ...choices.map((choice) => ({
                                    name: `One ${choice.name}`,
                                    note: noteOn(id, choice.unitIds, true),
                                })),
                            ],
                        },
                    ];
                })
                .sort(
                    (a, b) => a.left - b.left || a.name.localeCompare(b.name)
                ),
        }))
        .filter(({ students }) => students.length)
        .sort(
            (a, b) =>
                Number(b.isFirst) - Number(a.isFirst) ||
                a.title.localeCompare(b.title)
        )
        .map(({ id, title, students }) => ({ id, title, students }));
}

/** Three semesters ago to the newest, so coming sign-ups count. `semesters` is newest first. */
export function pastYear(
    semesters: ReadonlyArray<{ id: string }>,
    activeSemesterId: string | undefined
): Array<string> {
    const start = Math.max(
        0,
        semesters.findIndex(({ id }) => id === activeSemesterId)
    );
    return semesters.slice(0, start + SEMESTERS_IN_A_YEAR).map(({ id }) => id);
}
