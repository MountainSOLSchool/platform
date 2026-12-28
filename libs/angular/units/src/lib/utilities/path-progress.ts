import type { PathSummary, UnitSummary } from '@sol/ts/firebase/api-types';

export interface PathProgress {
    /** Required units, plus one for each "choose one". */
    total: number;
    left: number;
    /** Required units still to learn, by ID. */
    unitIds: Array<string>;
    /** Each "choose one" that nothing has been chosen for. */
    choices: Array<{ name: string; unitIds: Array<string> }>;
}

/** How far along a path a student is. The oak and the staff pages both count this way. */
export function pathProgress(
    path: Pick<PathSummary, 'unitIds' | 'electives'>,
    learned: ReadonlySet<string>,
    units: Readonly<Record<string, UnitSummary>>
): PathProgress {
    const isChoice = new Set(path.electives.flatMap(({ unitIds }) => unitIds));
    const required = path.unitIds.filter(
        (id) => units[id] && !isChoice.has(id)
    );
    const unitIds = required.filter((id) => !learned.has(id));
    const choices = path.electives
        .map(({ name, unitIds }) => ({
            name,
            unitIds: unitIds.filter((id) => units[id]),
        }))
        .filter(({ unitIds }) => !unitIds.some((id) => learned.has(id)));
    return {
        total: required.length + path.electives.length,
        left: unitIds.length + choices.length,
        unitIds,
        choices,
    };
}
