import type { SemesterClass, SemesterClassGroup } from '@sol/classes/domain';

/** For each unit, the first class that teaches it and can be joined now. */
export function openClassesByUnit(
    semesters: ReadonlyArray<{
        classes: Array<SemesterClass>;
        groups: Array<SemesterClassGroup>;
    }>,
    now: number
): Map<string, SemesterClass> {
    const open = semesters
        .flatMap(({ classes, groups }) => [
            ...classes,
            ...groups.flatMap(({ classes }) => classes),
        ])
        .filter(
            ({ registrationEndMs, pausedForEnrollment, forInformationOnly }) =>
                registrationEndMs >= now &&
                !pausedForEnrollment &&
                !forInformationOnly
        )
        .sort((a, b) => a.startMs - b.startMs);

    const byUnit = new Map<string, SemesterClass>();
    open.forEach((openClass) =>
        openClass.unitIds?.forEach((id) => {
            if (!byUnit.has(id)) byUnit.set(id, openClass);
        })
    );
    return byUnit;
}
