import type { UnitSummary } from '@sol/ts/firebase/api-types';
import { unitTitle } from './curriculum';

type Units = Readonly<Record<string, UnitSummary>>;

/** What a student has to learn before a unit, by ID. */
export const missingFirst = (
    { prereqUnitIds }: UnitSummary,
    learned: ReadonlySet<string>,
    units: Units
): Array<string> => prereqUnitIds.filter((id) => units[id] && !learned.has(id));

/** The new units a class would teach a student who's ready for them. */
export const readyUnitTitles = (
    classUnitIds: ReadonlyArray<string>,
    learned: ReadonlySet<string>,
    units: Units
): Array<string> =>
    classUnitIds
        .flatMap((id) => (units[id] && !learned.has(id) ? [units[id]] : []))
        .filter(
            (unit) =>
                // Give-backs are open to anyone, any time, so they say nothing.
                !unit.isRepeatable &&
                missingFirst(unit, learned, units).length === 0
        )
        .map(({ name }) => unitTitle(name));
