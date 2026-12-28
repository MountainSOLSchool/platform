const SEASONS = ['winter', 'spring', 'summer', 'fall'];
const SEMESTERS_IN_TWO_YEARS = 2 * SEASONS.length;

/** The units planned for each semester, by its ID, such as `spring2027`. */
export type UnitPlan = Readonly<Record<string, ReadonlyArray<string>>>;

export interface UnitPlanChange {
    semesterId: string;
    unitId: string;
    isPlanned: boolean;
}

/** Counts semesters, so the next one is always 1 more. */
export function semesterOrder(semesterId: string): number | undefined {
    const [, season, year] =
        /^(winter|spring|summer|fall)(20\d{2})$/.exec(semesterId) ?? [];
    return season
        ? Number(year) * SEASONS.length + SEASONS.indexOf(season)
        : undefined;
}

export function semesterAt(order: number): {
    id: string;
    season: string;
    year: number;
} {
    const season = SEASONS[order % SEASONS.length];
    const year = Math.floor(order / SEASONS.length);
    return {
        id: `${season}${year}`,
        season: season[0].toUpperCase() + season.slice(1),
        year,
    };
}

/** A semester nobody has changed repeats what was planned two years before it. */
export function plannedUnits(
    plan: UnitPlan,
    semesterId: string
): ReadonlyArray<string> {
    const order = semesterOrder(semesterId);
    if (order === undefined) return [];
    const same = Object.keys(plan)
        .map((id) => ({ id, before: order - (semesterOrder(id) ?? Infinity) }))
        .filter(
            ({ before }) => before >= 0 && before % SEMESTERS_IN_TWO_YEARS === 0
        )
        .sort((a, b) => a.before - b.before);
    return same.length ? plan[same[0].id] : [];
}

export function changePlan(
    plan: UnitPlan,
    { semesterId, unitId, isPlanned }: UnitPlanChange
): UnitPlan {
    const others = plannedUnits(plan, semesterId).filter((id) => id !== unitId);
    return {
        ...plan,
        [semesterId]: isPlanned ? [...others, unitId] : others,
    };
}
