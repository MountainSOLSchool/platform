import { pathProgress, semesterAt, semesterOrder } from '@sol/classes/domain';
import type {
    AskedUnit,
    AskTeachersResponse,
    FullUnitsAndPathsResponse,
    TeachingReply,
} from '@sol/ts/firebase/api-types';
import { CLOSE } from './two-year-map';

type Teacher = AskTeachersResponse['teachers'][number];

export interface UnitToAsk extends AskedUnit {
    name: string;
}

export interface UnitsToAsk {
    /** Planned for the semester on the two-year map. */
    planned: Array<UnitToAsk>;
    /** Anything else students need, or that teachers were asked about. */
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
    /** What each recent student has learned. */
    students: ReadonlyArray<ReadonlySet<string>>;
    plannedIds: ReadonlyArray<string>;
    askedIds: ReadonlyArray<string>;
}): UnitsToAsk {
    const helps = new Map<string, number>();
    const close = new Map<string, number>();
    const count = (counts: Map<string, number>, ids: ReadonlySet<string>) =>
        ids.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1));

    for (const learned of students) {
        // Sets, so a unit on two of a student's paths counts them once.
        const needed = new Set<string>();
        const finishing = new Set<string>();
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
                (id) => {
                    needed.add(id);
                    if (left <= CLOSE) finishing.add(id);
                }
            );
        }
        count(helps, needed);
        count(close, finishing);
    }

    const toList = (ids: Iterable<string>): Array<UnitToAsk> =>
        [...new Set(ids)]
            .filter((id) => units[id])
            .map((id) => ({
                unitId: id,
                name: units[id].name,
                helps: helps.get(id) ?? 0,
                close: close.get(id) ?? 0,
            }))
            .sort(
                (a, b) =>
                    b.close - a.close ||
                    b.helps - a.helps ||
                    a.name.localeCompare(b.name)
            );
    // Give-backs happen any time, so nobody has to be asked to teach them.
    const needed = [...helps.keys()].filter((id) => !units[id].isRepeatable);
    return {
        planned: toList(plannedIds),
        others: toList(
            [...needed, ...askedIds].filter((id) => !plannedIds.includes(id))
        ),
    };
}

/** Why a unit is worth teaching, in words staff and teachers both see. */
export function reasonToTeach({
    helps,
    close,
}: Pick<AskedUnit, 'helps' | 'close'>): string {
    if (!helps) return '';
    const students = `It helps ${helps} ${helps === 1 ? 'student' : 'students'}`;
    if (!close) return `${students}.`;
    if (helps === 1) return `${students}, who is close to graduating.`;
    return close === helps
        ? `${students}, ${helps === 2 ? 'both' : 'all'} close to graduating.`
        : `${students}, and ${close} of them ${close === 1 ? 'is' : 'are'} close to graduating.`;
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
                .map(teacherName)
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

export const teacherName = ({
    firstName,
    lastName,
}: Pick<Teacher, 'firstName' | 'lastName'>): string =>
    `${firstName} ${lastName}`.trim();

/** "spring 2027", from its ID. */
export function semesterName(semesterId: string): string {
    const order = semesterOrder(semesterId);
    if (order === undefined) return 'this semester';
    const { season, year } = semesterAt(order);
    return `${season.toLowerCase()} ${year}`;
}
