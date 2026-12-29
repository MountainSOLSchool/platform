import { pathProgress, semesterAt, semesterOrder } from '@sol/classes/domain';
import type {
    AskTeachersResponse,
    FullUnitsAndPathsResponse,
    TeachingReply,
} from '@sol/ts/firebase/api-types';
import type { RecentStudent } from './recent-students-loader';
import { CLOSE } from './two-year-map';

type Teacher = AskTeachersResponse['teachers'][number];

export interface UnitToAsk {
    id: string;
    name: string;
    /** Names of students who need it and are close to finishing a path. */
    close: Array<string>;
    /** Names of everyone else who needs it. */
    others: Array<string>;
}

export interface UnitsToAsk {
    /** Planned for the semester on the two-year map. */
    planned: Array<UnitToAsk>;
    /** Anything else students need, or that staff chose to ask about. */
    others: Array<UnitToAsk>;
}

/** The units worth asking about, those that help most students finish first. */
export function unitsToAsk({
    curriculum: { paths, units },
    students,
    plannedIds,
    askedIds,
}: {
    curriculum: FullUnitsAndPathsResponse;
    students: ReadonlyArray<RecentStudent & { name: string }>;
    plannedIds: ReadonlyArray<string>;
    askedIds: ReadonlyArray<string>;
}): UnitsToAsk {
    const close = new Map<string, Array<string>>();
    const others = new Map<string, Array<string>>();

    for (const { name, learned } of [...students].sort((a, b) =>
        a.name.localeCompare(b.name)
    )) {
        // By unit, so one on two of a student's paths lists them once.
        const needed = new Map<string, boolean>();
        for (const path of paths) {
            const isStarted = [
                ...path.unitIds,
                ...path.electives.flatMap(({ unitIds }) => unitIds),
            ].some((id) => learned.has(id));
            if (!isStarted) continue;
            const { left, unitIds, choices } = pathProgress(
                path,
                learned,
                units
            );
            [...unitIds, ...choices.flatMap(({ unitIds }) => unitIds)].forEach(
                (id) => needed.set(id, needed.get(id) || left <= CLOSE)
            );
        }
        needed.forEach((isClose, id) => {
            const names = isClose ? close : others;
            names.set(id, [...(names.get(id) ?? []), name]);
        });
    }

    const toList = (ids: Iterable<string>): Array<UnitToAsk> =>
        [...new Set(ids)]
            .filter((id) => units[id])
            .map((id) => ({
                id,
                name: units[id].name,
                close: close.get(id) ?? [],
                others: others.get(id) ?? [],
            }))
            .sort(
                (a, b) =>
                    b.close.length - a.close.length ||
                    b.others.length - a.others.length ||
                    a.name.localeCompare(b.name)
            );
    // Give-backs happen any time, so nobody has to be asked to teach them.
    const needed = [...close.keys(), ...others.keys()].filter(
        (id) => !units[id].isRepeatable
    );
    return {
        planned: toList(plannedIds),
        others: toList(
            [...needed, ...askedIds].filter((id) => !plannedIds.includes(id))
        ),
    };
}

/** Such as "Yes: Ash and Birch. Maybe: Cedar." */
export function repliesTo(
    unitId: string,
    teachers: ReadonlyArray<Teacher>
): string {
    const who = (reply: TeachingReply) =>
        new Intl.ListFormat('en-US').format(
            teachers
                .filter(({ answer }) => answer?.replies[unitId] === reply)
                .map(fullName)
        );
    return [
        { label: 'Yes', names: who('yes') },
        { label: 'Maybe', names: who('maybe') },
        { label: 'No', names: who('no') },
    ]
        .filter(({ names }) => names)
        .map(({ label, names }) => `${label}: ${names}.`)
        .join(' ');
}

export const fullName = ({
    firstName,
    lastName,
}: {
    firstName?: string;
    lastName?: string;
}): string => `${firstName ?? ''} ${lastName ?? ''}`.trim() || 'No name';

/** "spring 2027", from its ID. */
export function semesterName(semesterId: string): string {
    const order = semesterOrder(semesterId);
    if (order === undefined) return 'this semester';
    const { season, year } = semesterAt(order);
    return `${season.toLowerCase()} ${year}`;
}
