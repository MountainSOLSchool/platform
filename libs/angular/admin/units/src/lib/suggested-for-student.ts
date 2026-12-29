import type { UnitSummary } from '@sol/ts/firebase/api-types';
import { lastDayOf, type PastClass } from './past-classes';

export interface SuggestedUnit {
    unitId: string;
    name: string;
    /** Which classes taught it, newest first. */
    from: string;
    classes: Array<{ semesterId: string; classId: string }>;
}

/**
 * Units taught in classes a student was in, that nobody has answered for them.
 * Once staff finish marking a class, everyone left unmarked didn't learn it.
 */
export function suggestedForStudent(
    studentId: string,
    learned: ReadonlyArray<string>,
    {
        semesters,
        classes,
    }: {
        semesters: ReadonlyArray<{ id: string; name: string }>;
        classes: ReadonlyArray<PastClass>;
    },
    units: Readonly<Record<string, UnitSummary>>,
    today: string
): Array<SuggestedUnit> {
    const semesterName = new Map(semesters.map(({ id, name }) => [id, name]));
    const taught = classes
        .map((c) => ({ c, lastDay: lastDayOf(c) }))
        .filter(
            ({ c, lastDay }) =>
                lastDay &&
                lastDay < today &&
                !c.unitsMarkedOn &&
                c.studentIds.includes(studentId)
        )
        .sort((a, b) => b.lastDay.localeCompare(a.lastDay))
        .flatMap(({ c }) =>
            [...new Set(c.unitIds)]
                .filter(
                    (id) =>
                        units[id] &&
                        !units[id].isRepeatable &&
                        !learned.includes(id) &&
                        !c.notLearned[id]?.includes(studentId)
                )
                .map((unitId) => ({ unitId, c }))
        );
    return [...new Set(taught.map(({ unitId }) => unitId))].map((unitId) => {
        const from = taught.filter((t) => t.unitId === unitId);
        return {
            unitId,
            name: units[unitId].name,
            from: from
                .map(
                    ({ c }) =>
                        `${c.name}, ${semesterName.get(c.semesterId) ?? c.semesterId}`
                )
                .join(' · '),
            classes: from.map(({ c }) => ({
                semesterId: c.semesterId,
                classId: c.id,
            })),
        };
    });
}
