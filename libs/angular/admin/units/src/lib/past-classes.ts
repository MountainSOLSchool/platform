import { schoolDay } from '@sol/classes/domain';
import type { FullUnitsAndPathsResponse } from '@sol/ts/firebase/api-types';
import {
    suggestUnits,
    type Suggestion,
    type TaughtClass,
} from './suggest-units';

/** What the page reads from `getClassesForAdmin`. */
export interface PastClass extends TaughtClass {
    semesterId: string;
    startDate: string;
    endDate: string;
    studentIds: ReadonlyArray<string>;
    teachesNoUnits: boolean;
    hasOwnTopics: boolean;
    notLearned: Readonly<Record<string, ReadonlyArray<string>>>;
    unitsMarkedOn?: string;
}

export interface ToDo {
    id: string;
    semesterId: string;
    name: string;
    students: number;
    isOlder: boolean;
    /** Set when nobody has said what the class taught. */
    suggestions?: Array<Suggestion>;
    /** Otherwise, what it taught, and how many students are done with all of it. */
    units: Array<string>;
    marked: number;
}

/** Records before summer 2025 matter less, as most of those children left. */
const RECENT_FROM = '2025-06-01';

/** Most Mallards and Mapaches classes have no topics on record either. */
const HAS_OWN_TOPICS = /\b(mallards?|mapaches?)\b/i;

/** Past classes whose units aren't chosen, or not marked for everyone. */
export function toDos(
    classes: ReadonlyArray<PastClass>,
    learned: ReadonlyMap<string, ReadonlySet<string>>,
    curriculum: FullUnitsAndPathsResponse,
    today: string
): Array<ToDo> {
    return classes
        .map((c) => ({ c, lastDay: lastDayOf(c) }))
        .filter(
            ({ c, lastDay }) =>
                lastDay &&
                lastDay < today &&
                c.studentIds.length &&
                !c.teachesNoUnits &&
                !c.unitsMarkedOn
        )
        .sort((a, b) => b.lastDay.localeCompare(a.lastDay))
        .flatMap(({ c, lastDay }): Array<ToDo> => {
            const students = [...new Set(c.studentIds)];
            const units = c.unitIds.flatMap((id) => {
                const unit = curriculum.units[id];
                return unit && !unit.isRepeatable ? [unit] : [];
            });
            const marked = students.filter((student) =>
                units.every(
                    ({ id }) =>
                        learned.get(student)?.has(id) ||
                        c.notLearned[id]?.includes(student)
                )
            ).length;
            const toDo = {
                id: c.id,
                semesterId: c.semesterId,
                name: c.name,
                students: students.length,
                isOlder: lastDay < RECENT_FROM,
                units: units.map(({ name }) => name),
                marked,
            };
            if (units.length) return marked < students.length ? [toDo] : [];
            return c.unitIds.length ||
                c.hasOwnTopics ||
                HAS_OWN_TOPICS.test(c.name)
                ? []
                : [
                      {
                          ...toDo,
                          marked: 0,
                          suggestions: suggestUnits(c, classes, curriculum),
                      },
                  ];
        });
}

export const lastDayOf = ({ startDate, endDate }: PastClass): string => {
    const last = endDate || startDate;
    return last ? schoolDay(Date.parse(last)) : '';
};
