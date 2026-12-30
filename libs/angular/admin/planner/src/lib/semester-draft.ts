import { choiceTitle, pathTitle, unitTitle } from '@sol/angular/units';
import {
    type DraftClass,
    gradesFor,
    pathProgress,
    plannedUnits,
    type SemesterDraft,
    type SemesterDrafts,
    type UnitPlan,
} from '@sol/classes/domain';
import type {
    AskTeachersResponse,
    FullUnitsAndPathsResponse,
    TeachingDay,
    TeachingReply,
} from '@sol/ts/firebase/api-types';
import { fullName } from './ask-teachers';
import type { RecentStudent } from './recent-students-loader';
import { CLOSE } from './two-year-map';

type Teachers = AskTeachersResponse['teachers'];
type Units = FullUnitsAndPathsResponse['units'];

export const DAY_NAMES: Record<TeachingDay, string> = {
    Mon: 'Monday',
    Tue: 'Tuesday',
    Wed: 'Wednesday',
    Thu: 'Thursday',
    Fri: 'Friday',
    Sat: 'Saturday',
};

/** A path a student has started and not finished. */
export interface Journey {
    studentId: string;
    name: string;
    path: string;
    /** A unit, or a "choose one" that any of its units would meet. */
    needs: Array<{ title: string; unitIds: Array<string> }>;
    /** How many more only a give-back would meet. Those aren't taught in class. */
    giveBacks: number;
}

export const list = (words: ReadonlyArray<string>): string =>
    new Intl.ListFormat('en-US').format(words);

/** Every unit in the draft's classes. */
export const unitsIn = ({ classes }: SemesterDraft): Array<string> =>
    classes.filter(({ isOut }) => !isOut).flatMap(({ unitIds }) => unitIds);

/** What the semesters before this one should teach: the draft staff are going with, or else the map. */
export function unitsBefore(
    semesterIds: ReadonlyArray<string>,
    drafts: Readonly<Record<string, SemesterDrafts>>,
    plan: UnitPlan
): Set<string> {
    return new Set(
        semesterIds.flatMap((id) => {
            const picked = drafts[id]?.drafts.find(
                (draft) => draft.id === drafts[id].pickedId
            );
            return picked ? unitsIn(picked) : plannedUnits(plan, id);
        })
    );
}

export function journeys(
    { paths, units }: FullUnitsAndPathsResponse,
    students: ReadonlyArray<RecentStudent & { name: string }>,
    before: ReadonlySet<string>
): Array<Journey> {
    return (
        [...students]
            .sort((a, b) => a.name.localeCompare(b.name))
            .flatMap(({ id, name, learned }) =>
                paths
                    // A path counts as started only by what they really learned.
                    .filter(({ unitIds, electives }) =>
                        [
                            ...unitIds,
                            ...electives.flatMap(({ unitIds }) => unitIds),
                        ].some((unitId) => learned.has(unitId))
                    )
                    .map((path) => {
                        const { unitIds, choices } = pathProgress(
                            path,
                            new Set([...learned, ...before]),
                            units
                        );
                        const needs = [
                            ...unitIds.map((unitId) => ({
                                title: unitTitle(units[unitId].name),
                                unitIds: [unitId],
                            })),
                            ...choices.map(({ name, unitIds }) => ({
                                title: choiceTitle(name),
                                unitIds,
                            })),
                        ];
                        const taught = needs.filter(({ unitIds }) =>
                            unitIds.some(
                                (unitId) => !units[unitId].isRepeatable
                            )
                        );
                        return {
                            studentId: id,
                            name,
                            path: pathTitle(path.name),
                            needs: taught,
                            giveBacks: needs.length - taught.length,
                        };
                    })
            )
            // With only give-backs left, no class would help them finish.
            .filter(({ needs }) => needs.length)
    );
}

/** Counts give-backs, as every other page does. */
export const isClose = ({ needs, giveBacks }: Journey): boolean =>
    needs.length + giveBacks <= CLOSE;

export const giveBackText = (count: number): string =>
    count > 1 ? `${count} give-backs` : count ? 'a give-back' : '';

export function needsAfter(
    { needs }: Journey,
    taught: ReadonlySet<string>
): Journey['needs'] {
    return needs.filter(({ unitIds }) => !unitIds.some((id) => taught.has(id)));
}

/** How many students would have a finished path. */
export const graduateCount = (
    all: ReadonlyArray<Journey>,
    taught: ReadonlySet<string>
): number =>
    new Set(
        all
            .filter((journey) => !needsAfter(journey, taught).length)
            .map(({ studentId }) => studentId)
    ).size;

export interface Helped {
    close: Array<string>;
    others: Array<string>;
}

/** Names of the students who need any of these units, each once. */
export function whoNeeds(
    unitIds: ReadonlyArray<string>,
    all: ReadonlyArray<Journey>
): Helped {
    const taught = new Set(unitIds);
    const helped = all.filter(
        (journey) => needsAfter(journey, taught).length < journey.needs.length
    );
    const close = namesById(helped.filter(isClose));
    const others = namesById(helped);
    close.forEach((_, id) => others.delete(id));
    return { close: [...close.values()], others: [...others.values()] };
}

const namesById = (all: ReadonlyArray<Journey>): Map<string, string> =>
    new Map(all.map(({ studentId, name }) => [studentId, name]));

export interface Suggestion extends Helped {
    unitId: string;
    /** How many more students would finish a path. */
    more: number;
}

/** Units the draft leaves out, those that help most students finish first. */
export function suggestUnits({
    units,
    all,
    taught,
    skip,
    plannedIds,
}: {
    units: Units;
    all: ReadonlyArray<Journey>;
    taught: ReadonlySet<string>;
    /** Units already in one of the draft's classes, even one taken out. */
    skip: ReadonlySet<string>;
    plannedIds: ReadonlyArray<string>;
}): Array<Suggestion> {
    const now = graduateCount(all, taught);
    const needed = all.flatMap(({ needs }) =>
        needs.flatMap(({ unitIds }) => unitIds)
    );
    return (
        [...new Set([...plannedIds, ...needed])]
            // Give-backs happen any time, so they aren't classes.
            .filter(
                (id) => units[id] && !units[id].isRepeatable && !skip.has(id)
            )
            .map((unitId) => ({
                unitId,
                ...whoNeeds([unitId], all),
                more: graduateCount(all, new Set([...taught, unitId])) - now,
            }))
            .sort(
                (a, b) =>
                    b.more - a.more ||
                    b.close.length - a.close.length ||
                    b.others.length - a.others.length ||
                    units[a.unitId].name.localeCompare(units[b.unitId].name)
            )
    );
}

export const blankClass = (
    unitIds: ReadonlyArray<string> = []
): DraftClass => ({
    title: '',
    unitIds,
    teacherId: '',
    day: '',
    audience: '',
    isAgreed: false,
    isOut: false,
});

const READINESS: Partial<Record<TeachingReply, number>> = { yes: 2, maybe: 1 };

/** Someone who'd teach all of it, on a day they're free. */
export function withTeacher(
    draftClass: DraftClass,
    teachers: Teachers,
    others: ReadonlyArray<DraftClass> = []
): DraftClass {
    const classesOf = (id: string) =>
        others.filter(({ teacherId }) => teacherId === id);
    const [best] = teachers
        .map((teacher) => ({
            teacher,
            ready: Math.min(
                ...draftClass.unitIds.map(
                    (id) => READINESS[teacher.answer?.replies[id] ?? 'no'] ?? 0
                )
            ),
        }))
        .filter(({ ready }) => ready > 0 && Number.isFinite(ready))
        .sort(
            (a, b) =>
                b.ready - a.ready ||
                classesOf(a.teacher.id).length - classesOf(b.teacher.id).length
        );
    if (!best) return draftClass;
    const { id, answer } = best.teacher;
    const taken = new Set(classesOf(id).map(({ day }) => day));
    const days = answer?.days ?? [];
    return {
        ...draftClass,
        teacherId: id,
        day: days.find((day) => !taken.has(day)) ?? days[0] ?? '',
    };
}

/** "Medic 1.1: Basic first aid" is about Medic. */
const themeOf = (name: string): string => name.split(/ \d/)[0];

/** What a new draft starts with: the map's units, with those on one theme together. */
export function startingClasses(
    plannedIds: ReadonlyArray<string>,
    units: Units,
    teachers: Teachers
): Array<DraftClass> {
    const themes = new Map<string, Array<string>>();
    plannedIds
        .filter((id) => units[id] && !units[id].isRepeatable)
        .sort((a, b) => units[a].name.localeCompare(units[b].name))
        .forEach((id) => {
            const theme = themeOf(units[id].name);
            themes.set(theme, [...(themes.get(theme) ?? []), id]);
        });
    return [...themes.values()].reduce<Array<DraftClass>>(
        (classes, unitIds) => [
            ...classes,
            withTeacher(blankClass(unitIds), teachers, classes),
        ],
        []
    );
}

export const classTitle = (
    { title, unitIds }: Pick<DraftClass, 'title' | 'unitIds'>,
    units: Units,
    otherwise = 'New class'
): string =>
    title.trim() ||
    list(
        unitIds.filter((id) => units[id]).map((id) => unitTitle(units[id].name))
    ) ||
    otherwise;

export interface ExistingClass {
    id: string;
    name: string;
    unitIds: ReadonlyArray<string>;
}

/** Says so when the semester already has a class like this, which staff may not want twice. */
export function alreadyThere(
    { name, unitIds }: Pick<ExistingClass, 'name' | 'unitIds'>,
    existing: ReadonlyArray<ExistingClass>
): string {
    const plain = (text: string) => text.trim().toLowerCase();
    if (existing.some((one) => plain(one.name) === plain(name))) {
        return 'This semester already has a class with this name.';
    }
    const similar = existing.find((one) =>
        one.unitIds.some((id) => unitIds.includes(id))
    );
    if (!similar) return '';
    const isAll = unitIds.every((id) => similar.unitIds.includes(id));
    return `${similar.name || 'A class with no name'} already teaches ${isAll ? 'this' : 'some of this'}.`;
}

/** Whether the teacher has agreed to it, in words. */
export function teacherSays(
    { teacherId, unitIds, day }: DraftClass,
    teachers: Teachers,
    units: Units
): { text: string; isReady: boolean } {
    const teacher = teachers.find(({ id }) => id === teacherId);
    if (!teacher) return { text: 'No teacher yet', isReady: false };
    const name = fullName(teacher);
    const { answer } = teacher;
    if (!answer) return { text: `${name} hasn't answered yet`, isReady: false };

    const those = (reply: TeachingReply | undefined) =>
        unitIds.filter((id) => units[id] && answer.replies[id] === reply);
    const about = (ids: Array<string>) =>
        ids.length < unitIds.length
            ? ` to ${list(ids.map((id) => unitTitle(units[id].name)))}`
            : '';
    const [no, unsaid, maybe] = [those('no'), those(undefined), those('maybe')];
    const said = no.length
        ? `said no${about(no)}`
        : unsaid.length || !unitIds.length
          ? "hasn't said yes to all of this"
          : maybe.length
            ? `said maybe${about(maybe)}`
            : 'said yes';
    const isBusy =
        !!day && !!answer.days.length && !answer.days.some((d) => d === day);
    const isYes = said === 'said yes';
    return {
        text: `${name} ${said}${
            isBusy
                ? `${isYes ? ', but' : ', and'} isn't free on ${DAY_NAMES[day as TeachingDay]}s`
                : ''
        }`,
        isReady: isYes && !isBusy,
    };
}

/** What a class made from it starts with. */
export function classDetails(
    { title, unitIds, teacherId, day, audience }: DraftClass,
    teachers: Teachers,
    units: Units
): string {
    const teacher = teachers.find(({ id }) => id === teacherId);
    const grades = gradesFor(audience);
    return [
        title.trim() &&
            classTitle({ title: '', unitIds }, units, 'No units yet'),
        DAY_NAMES[day as TeachingDay] ?? 'No day yet',
        teacher ? fullName(teacher) : 'No teacher yet',
        grades
            ? audience.trim()
            : `Grades 2 to 12 until you change them${audience ? ` (the draft says "${audience}")` : ''}`,
    ]
        .filter(Boolean)
        .join(' · ');
}

export function nextDraftName(drafts: ReadonlyArray<SemesterDraft>): string {
    const names = new Set(drafts.map(({ name }) => name));
    let n = 1;
    while (names.has(`Draft ${n}`)) n++;
    return `Draft ${n}`;
}
