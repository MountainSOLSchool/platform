type Units = Readonly<Record<string, unknown>>;

export interface PathProgress {
    /** Required units, plus one for each "choose one". */
    total: number;
    left: number;
    /** Required units still to learn, by ID. */
    unitIds: Array<string>;
    /** Each "choose one" that nothing has been chosen for. */
    choices: Array<{ name: string; unitIds: Array<string> }>;
}

/** How far along a path a student is. Everything that counts this uses it. */
export function pathProgress(
    path: {
        unitIds: Array<string>;
        electives: Array<{ name: string; unitIds: Array<string> }>;
    },
    learned: ReadonlySet<string>,
    units: Units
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

/** What a student has to learn before a unit, by ID. */
export const missingFirst = (
    { prereqUnitIds }: { prereqUnitIds: Array<string> },
    learned: ReadonlySet<string>,
    units: Units
): Array<string> => prereqUnitIds.filter((id) => units[id] && !learned.has(id));
