import { choiceTitle } from '@sol/angular/units';
import {
    pathProgress,
    plannedUnits,
    semesterAt,
    semesterOrder,
    type SemesterClass,
    type UnitPlan,
} from '@sol/classes/domain';
import type { FullUnitsAndPathsResponse } from '@sol/ts/firebase/api-types';

const TWO_YEARS = 8;
/** On a phone, only the last year shows. */
const YEAR = 4;
export const CLOSE = 4;

export interface Column {
    id: string;
    season: string;
    year: number;
    when: 'past' | 'now' | 'ahead';
    isOld: boolean;
}

export type CellState = 'taught' | 'missed' | 'planned' | 'empty';

export interface Cell {
    column: Column;
    state: CellState;
    /** For someone who can't see the square. */
    label: string;
    /** A class already teaches it, or the semester has begun. */
    isFixed: boolean;
}

export interface Row {
    id: string;
    name: string;
    note?: string;
    needs: number;
    close: number;
    cells: Array<Cell>;
}

export interface RowGroup {
    title?: string;
    rows: Array<Row>;
}

export interface PathMap {
    groups: Array<RowGroup>;
    summary: string;
}

/** The semester families are signing up for, or else today's. */
export function currentSemester(
    activeSemesterId: string | undefined,
    today: Date
): number {
    return (
        semesterOrder(activeSemesterId ?? '') ??
        // December is already the next year's winter.
        today.getFullYear() * YEAR + Math.floor((today.getMonth() + 1) / 3)
    );
}

/** Two years each way. */
export const toColumns = (now: number): Array<Column> =>
    Array.from({ length: 2 * TWO_YEARS + 1 }, (_, i) => {
        const away = i - TWO_YEARS;
        return {
            ...semesterAt(now + away),
            when: away < 0 ? 'past' : away ? 'ahead' : 'now',
            isOld: away < -YEAR,
        };
    });

/** A class nobody joined taught nobody, once it's over. */
export function unitsTaught(
    classes: ReadonlyArray<SemesterClass>,
    now: number
): Set<string> {
    return new Set(
        classes
            .filter(({ enrolledCount, endMs }) => enrolledCount || endMs >= now)
            .flatMap(({ unitIds = [] }) => unitIds)
    );
}

export function buildPathMap({
    pathId,
    curriculum: { paths, units },
    columns,
    taught,
    plan,
    students,
}: {
    pathId: string;
    curriculum: FullUnitsAndPathsResponse;
    columns: ReadonlyArray<Column>;
    /** Units by semester ID. */
    taught: ReadonlyMap<string, ReadonlySet<string>>;
    plan: UnitPlan;
    /** What each recent student has learned. */
    students: ReadonlyArray<ReadonlySet<string>>;
}): PathMap {
    const path = paths.find(({ id }) => id === pathId);
    if (!path) return { groups: [], summary: '' };

    const planned = new Map(
        columns.map(({ id }) => [id, new Set(plannedUnits(plan, id))])
    );
    const pathUnits = new Set([
        ...path.unitIds,
        ...path.electives.flatMap(({ unitIds }) => unitIds),
    ]);
    const working = students
        .filter((learned) => [...pathUnits].some((id) => learned.has(id)))
        .map((learned) => pathProgress(path, learned, units))
        .filter(({ left }) => left > 0);

    const toRow = (
        id: string,
        isNeeded: (progress: (typeof working)[number]) => boolean
    ): Row => {
        const { name } = units[id];
        const cells = columns.map((column): Cell => {
            const isTaught = !!taught.get(column.id)?.has(id);
            const isPlanned = !!planned.get(column.id)?.has(id);
            const state = isTaught
                ? 'taught'
                : !isPlanned
                  ? 'empty'
                  : column.when === 'past'
                    ? 'missed'
                    : 'planned';
            const isFixed = isTaught || column.when !== 'ahead';
            return {
                column,
                state,
                isFixed,
                label: isFixed
                    ? describeCell(state, column)
                    : `${name}, ${column.season} ${column.year}`,
            };
        });
        const needing = working.filter(isNeeded);
        return {
            id,
            name,
            note: noteOn(cells),
            needs: needing.length,
            close: needing.filter(({ left }) => left <= CLOSE).length,
            cells,
        };
    };

    const choices = new Set(path.electives.flatMap(({ unitIds }) => unitIds));
    const groups: Array<RowGroup> = [
        {
            rows: path.unitIds
                .filter((id) => units[id] && !choices.has(id))
                .map((id) => toRow(id, ({ unitIds }) => unitIds.includes(id))),
        },
        ...path.electives.map((choice) => ({
            title: `Choose one: ${choiceTitle(choice.name)}`,
            rows: choice.unitIds
                // Give-backs happen any time, so no semester is theirs.
                .filter((id) => units[id] && !units[id].isRepeatable)
                .map((id) =>
                    toRow(id, ({ choices }) =>
                        choices.some(({ name }) => name === choice.name)
                    )
                ),
        })),
    ].filter(({ rows }) => rows.length);

    const isAhead = ({ cells }: Row) =>
        cells.some(
            ({ column, state }) => column.when !== 'past' && state !== 'empty'
        );
    const [required, ...choosing] = groups;
    const bare = [
        ...required.rows.map(isAhead),
        ...choosing.map(({ rows }) => rows.some(isAhead)),
    ].filter((is) => !is).length;

    return {
        groups,
        summary: bare
            ? `${bare} still ${bare === 1 ? 'needs' : 'need'} a semester in the next two years.`
            : 'Everything on this path has a semester in the next two years.',
    };
}

const describeCell = (state: CellState, { season, year }: Column): string =>
    ({
        taught: `Taught ${season} ${year}`,
        missed: `Planned for ${season} ${year}, not taught`,
        planned: `Planned for ${season} ${year}, no class yet`,
        empty: '',
    })[state];

/** Only what needs a decision: a miss nobody has made up for, or a long gap. */
function noteOn(cells: ReadonlyArray<Cell>): string | undefined {
    const last = (state: CellState) =>
        cells.map((cell) => cell.state).lastIndexOf(state);
    const missed = last('missed');
    if (missed > last('taught')) {
        const { season, year } = cells[missed].column;
        return `Missed in ${season.toLowerCase()} ${year}`;
    }
    return last('taught') < 0
        ? 'Not recorded in any class for two years'
        : undefined;
}
