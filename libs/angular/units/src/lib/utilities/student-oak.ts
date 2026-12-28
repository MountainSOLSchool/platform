import type { SemesterClass } from '@sol/classes/domain';
import type { FullUnitsAndPathsResponse } from '@sol/ts/firebase/api-types';
import type { OakPath } from '../drawing/oak-drawing';
import { choiceTitle, pathTitle, unitLead, unitTitle } from './curriculum';
import { pathProgress } from './path-progress';
import { missingFirst } from './ready-units';

const FIRST_PATH = 'Ranger';
/** Any more units than this, learned ahead of Ranger, and their paths get limbs. */
const MAX_SHOOTS = 2;

export type UnitState = 'learned' | 'open' | 'ready' | 'later';

export interface OakUnit {
    id: string;
    title: string;
    lead: string;
    state: UnitState;
    /** With `open`: the class that teaches it. */
    openClass?: SemesterClass;
    /** With `later`: the units to learn first. */
    after: Array<string>;
}

/** One place on the page: some words, and the part of the oak they're about. */
export interface OakStop {
    id: string;
    /** Whose color it wears; none for the student's own. */
    path?: string;
    title: string;
    /** A shorter title, for the tag on its branch. */
    tag?: string;
    summary: string;
    /** What a button to it says, when the summary is too long for one. */
    note?: string;
    /** The stops it sits inside, outermost first. */
    crumbs: Array<string>;
    units: Array<OakUnit>;
    /** The stops one tap away. */
    inside: Array<string>;
}

export interface StudentOak {
    name: string;
    /** A young oak is all Ranger. A grown one has a limb for each of `paths`. */
    isYoung: boolean;
    paths: Array<string>;
    /** Units learned on other paths while the oak is young. */
    shoots: Array<[path: string, unitId: string]>;
    /** The first is the whole oak. */
    stops: Array<OakStop>;
    /** An open class that teaches something the student is ready for. */
    next?: { unit: string; openClass: SemesterClass };
}

export const stopId = (...names: Array<string>): string =>
    names
        .map((name) =>
            name
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '')
        )
        .join('/');

const isLearned = ({ state }: OakUnit) => state === 'learned';

export function buildStudentOak({
    name,
    completedUnitIds,
    curriculum: { paths, units },
    oakPaths,
    groupOrder,
    openClasses,
}: {
    name: string;
    completedUnitIds: ReadonlyArray<string>;
    curriculum: FullUnitsAndPathsResponse;
    oakPaths: ReadonlyArray<OakPath>;
    /** Each path's groups from the trunk outward, so the view moves along the limb. */
    groupOrder: Readonly<Record<string, { groups: Array<string> }>>;
    openClasses: ReadonlyMap<string, SemesterClass>;
}): StudentOak {
    const learned = new Set(completedUnitIds);

    const toUnit = (id: string, anyoneCanStart = false): OakUnit => {
        const unit = units[id];
        const missing = anyoneCanStart
            ? []
            : missingFirst(unit, learned, units);
        const openClass = openClasses.get(id);
        return {
            id,
            title: unitTitle(unit.name),
            lead: unitLead(unit.description),
            state: learned.has(id)
                ? 'learned'
                : missing.length
                  ? 'later'
                  : openClass
                    ? 'open'
                    : 'ready',
            openClass,
            after: missing.map((id) => unitTitle(units[id].name)),
        };
    };

    const branches = oakPaths.map((oakPath) => {
        const { unitIds = [], electives = [] } =
            paths.find(({ name }) => name === oakPath.name) ?? {};
        const order = groupOrder[oakPath.name]?.groups ?? [];
        const place = (group: string) =>
            (order.indexOf(group) + order.length + 1) % (order.length + 1);
        const groups = [...oakPath.groups]
            .sort((a, b) => place(a.name) - place(b.name))
            .map(({ name, units }) => ({
                name,
                units: units.map((id) => toUnit(id)),
            }));
        const choices = electives.map(({ name, unitIds }) => ({
            name,
            units: unitIds
                .filter((id) => units[id])
                // The portal lists requirements for these, but they're open to all.
                .map((id) => toUnit(id, /^give back/i.test(name))),
        }));
        const required = groups.flatMap(({ units }) => units);
        const { total, left } = pathProgress(
            { unitIds, electives },
            learned,
            units
        );
        return {
            name: oakPath.name,
            groups,
            choices,
            total,
            done: total - left,
            learned: [...required, ...choices.flatMap(({ units }) => units)]
                .filter(isLearned)
                .filter(
                    (unit, i, all) =>
                        all.findIndex(({ id }) => id === unit.id) === i
                ),
        };
    });
    type Branch = (typeof branches)[number];

    const first = branches.find(({ name }) => name === FIRST_PATH);
    // Paths share some units. One unit starts one path: the one furthest along.
    const counted = new Set(first?.learned.map(({ id }) => id));
    const startedPaths = new Map(
        branches
            .filter(({ name }) => name !== FIRST_PATH)
            .sort((a, b) => b.learned.length - a.learned.length)
            .map(({ name, learned }) => {
                const ahead = learned.filter(({ id }) => !counted.has(id));
                ahead.forEach(({ id }) => counted.add(id));
                return [name, ahead] as const;
            })
    );
    const others = branches.flatMap((branch) => {
        const ahead = startedPaths.get(branch.name) ?? [];
        return ahead.length ? [{ branch, ahead }] : [];
    });
    const shoots = others.flatMap(({ branch, ahead }) =>
        ahead.map(({ id }): [string, string] => [branch.name, id])
    );
    const isYoung =
        !!first && first.done < first.total && shoots.length <= MAX_SHOOTS;

    const home = stopId('oak');

    const groupStops = (
        branch: Branch,
        crumbs: Array<string>
    ): Array<OakStop> => [
        ...branch.groups.map(({ name, units }) => ({
            id: stopId(branch.name, name),
            path: branch.name,
            title: name,
            summary: countLearned(units),
            crumbs,
            units,
            inside: [],
        })),
        ...branch.choices.map(({ name, units }) => ({
            id: stopId(branch.name, choiceTitle(name), 'choice'),
            path: branch.name,
            title: choiceTitle(name),
            summary: units.some(isLearned) ? 'Chosen' : 'Choose one',
            crumbs,
            units,
            inside: [],
        })),
    ];

    const drawn = isYoung
        ? [first]
        : [...(first ? [first] : []), ...others.map(({ branch }) => branch)];

    const stops: Array<OakStop> = isYoung
        ? [
              ...groupStops(first, [home]),
              ...others.map(({ branch, ahead }) => ({
                  id: stopId(branch.name),
                  path: branch.name,
                  title: `${pathTitle(branch.name)} Path`,
                  tag: pathTitle(branch.name),
                  summary: `${pathTitle(branch.name)} opens after ${FIRST_PATH}. Units ${name} has already learned will count.`,
                  note: `${ahead.length} learned`,
                  crumbs: [home],
                  units: ahead,
                  inside: [],
              })),
          ]
        : drawn.flatMap((branch) => {
              const id = stopId(branch.name);
              const groups = groupStops(branch, [home, id]);
              return [
                  {
                      id,
                      path: branch.name,
                      title: `The ${pathTitle(branch.name)} Path`,
                      tag: pathTitle(branch.name),
                      summary: `${branch.done} of ${branch.total} learned`,
                      crumbs: [home],
                      units: [],
                      inside: groups.map(({ id }) => id),
                  },
                  ...groups,
              ];
          });

    // Some units belong to no path. The student still earned them.
    const shown = new Set(
        branches.flatMap(({ learned }) => learned.map(({ id }) => id))
    );
    const extra = [...learned].filter((id) => units[id] && !shown.has(id));
    if (extra.length) {
        stops.push({
            id: stopId('also'),
            title: 'Also learned',
            summary: '',
            crumbs: [home],
            units: extra.map((id) => toUnit(id)),
            inside: [],
        });
    }

    const learnedCount = [...learned].filter((id) => units[id]).length;

    const nextUnit = drawn
        .flatMap(({ groups }) => groups.flatMap(({ units }) => units))
        .find(({ state }) => state === 'open');

    return {
        name,
        isYoung,
        paths: drawn.map(({ name }) => name),
        shoots: isYoung ? shoots : [],
        stops: [
            {
                id: home,
                title: name,
                summary: isYoung
                    ? `${first.done} of ${first.total} ${FIRST_PATH} units learned`
                    : `${learnedCount} ${learnedCount === 1 ? 'unit' : 'units'} learned`,
                crumbs: [],
                units: [],
                inside: stops
                    .filter(({ crumbs }) => crumbs.length === 1)
                    .map(({ id }) => id),
            },
            ...stops,
        ],
        next: nextUnit?.openClass && {
            unit: nextUnit.title,
            openClass: nextUnit.openClass,
        },
    };
}

function countLearned(units: Array<OakUnit>): string {
    const count = units.filter(isLearned).length;
    return count === units.length
        ? 'All learned'
        : `${count} of ${units.length} learned`;
}
