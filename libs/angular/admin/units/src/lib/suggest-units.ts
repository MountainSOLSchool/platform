import type { FullUnitsAndPathsResponse } from '@sol/ts/firebase/api-types';

export interface TaughtClass {
    id: string;
    name: string;
    description: string;
    unitIds: ReadonlyArray<string>;
}

export interface Suggestion {
    unitId: string;
    name: string;
    reason: string;
    /** Classes with the same name usually taught it, so it's likely right. */
    wasTaughtBefore: boolean;
}

type Curriculum = FullUnitsAndPathsResponse;

const MOST_FROM_WORDS = 4;

/** Words that say how hard or long something is, not what it's about. */
const NOT_A_TOPIC = new Set(
    `and the for with your from intro introduction basic basics advanced
    intermediate intensive skills skill independent study studies project
    projects part iii prep methods other day week weekend practical final`.split(
        /\s+/
    )
);

/** So that "Fires" matches "Fire", and "Cooking" matches "Cook". */
const stem = (word: string) =>
    word
        .replace(/ies$/, 'y')
        .replace(/(ing|ers|er|es|s)$/, '')
        .replace(/(.)\1$/, '$1');

const topicsOf = (text: string): Set<string> =>
    new Set(
        text
            .replace(/<[^>]+>/g, ' ')
            .toLowerCase()
            .split(/[^a-z]+/)
            .filter((word) => word.length > 2 && !NOT_A_TOPIC.has(word))
            .map(stem)
    );

const nameKey = (name: string) => [...topicsOf(name)].sort().join(' ');

/** Without an unused copy of a unit that's also on a path. */
export function choosableUnits({ paths, units }: Curriculum) {
    const onPaths = new Set(
        paths.flatMap(({ unitIds, electives }) => [
            ...unitIds,
            ...electives.flatMap((elective) => elective.unitIds),
        ])
    );
    const sameName = (name: string) => name.trim().toLowerCase();
    const namesOnPaths = new Set(
        Object.values(units)
            .filter(({ id }) => onPaths.has(id))
            .map(({ name }) => sameName(name))
    );
    return Object.values(units)
        .filter(
            ({ id, name }) =>
                onPaths.has(id) || !namesOnPaths.has(sameName(name))
        )
        .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * What a class may have taught, for staff to check. What classes with the same
 * name taught comes first: tried on the school's own classes in December 2026,
 * that was right 21 times in 25, and matching words 27 times in 45.
 */
export function suggestUnits(
    theClass: TaughtClass,
    allClasses: ReadonlyArray<TaughtClass>,
    curriculum: Curriculum
): Array<Suggestion> {
    const units = choosableUnits(curriculum);
    const key = nameKey(theClass.name);
    const others = key
        ? allClasses.filter(
              ({ id, name, unitIds }) =>
                  id !== theClass.id && unitIds.length && nameKey(name) === key
          )
        : [];
    const before = units
        .filter(
            ({ id }) =>
                others.filter(({ unitIds }) => unitIds.includes(id)).length *
                    2 >
                others.length
        )
        .map(({ id, name }) => ({
            unitId: id,
            name,
            reason: 'Taught when this class ran before',
            wasTaughtBefore: true,
        }));

    const inName = topicsOf(theClass.name);
    const inAll = new Set([...inName, ...topicsOf(theClass.description)]);
    const fromWords = units
        .filter(({ id }) => !before.some(({ unitId }) => unitId === id))
        .flatMap(({ id, name }) => {
            // "Fire 2.3: Cookfires" is about cookfires.
            const topics = [...topicsOf(name.replace(/^[^:]*:/, ''))];
            const named = topics.filter((topic) => inName.has(topic)).length;
            const found = topics.filter((topic) => inAll.has(topic)).length;
            // One word in a description is often just in passing.
            const isLikely =
                named > 0 || (topics.length > 1 && found === topics.length);
            return isLikely
                ? [
                      {
                          score: (2 * named + found) / topics.length,
                          suggestion: {
                              unitId: id,
                              name,
                              reason: named
                                  ? 'Matches its name'
                                  : 'Matches its description',
                              wasTaughtBefore: false,
                          },
                      },
                  ]
                : [];
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, MOST_FROM_WORDS)
        .map(({ suggestion }) => suggestion);

    return [...before, ...fromWords];
}
