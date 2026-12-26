import type {
    CompletedUnitsChange,
    GetCompletedUnitsResponse,
} from '@sol/ts/firebase/api-types';

/** Which students have been ticked for each unit. */
export type Marks = ReadonlyMap<string, ReadonlySet<string>>;

export function setMarked(
    marks: Marks,
    unitId: string,
    studentIds: ReadonlyArray<string>,
    isMarked: boolean
): Marks {
    const students = new Set(marks.get(unitId));
    studentIds.forEach((id) =>
        isMarked ? students.add(id) : students.delete(id)
    );
    return new Map(marks).set(unitId, students);
}

export function toChanges(marks: Marks): Array<CompletedUnitsChange> {
    const byStudent = new Map<string, Array<string>>();
    marks.forEach((students, unitId) =>
        students.forEach((id) =>
            byStudent.set(id, [...(byStudent.get(id) ?? []), unitId])
        )
    );
    return [...byStudent].map(([studentId, add]) => ({
        studentId,
        add,
        remove: [],
    }));
}

export const toUndo = (
    applied: ReadonlyArray<CompletedUnitsChange>
): Array<CompletedUnitsChange> =>
    applied
        .filter(({ add, remove }) => add.length || remove.length)
        .map(({ studentId, add, remove }) => ({
            studentId,
            add: remove,
            remove: add,
        }));

export const learnedUnits = ({
    completedUnits,
}: GetCompletedUnitsResponse): Set<string> =>
    new Set(
        completedUnits.flatMap((unit) =>
            unit.type === 'regular' ? [unit.unitId] : []
        )
    );

export const count = (n: number, thing: string): string =>
    `${n} ${thing}${n === 1 ? '' : 's'}`;
