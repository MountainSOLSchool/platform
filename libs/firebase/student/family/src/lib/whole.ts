import {
    checkChild,
    checkFamily,
    type ChildAnswers,
    type ChildDetails,
    type Family,
    type NewStudentDbEntry,
} from '@sol/student/domain';
import { writeChild } from './child-sections';
import { SECTION_NAMES, SECTIONS } from './family-sections';

const CHILD_SECTIONS: ReadonlyArray<keyof ChildDetails> = [
    'basics',
    'about',
    'livesWith',
    'health',
    'outdoors',
];

/** Checks sections nobody has opened too, not only the ones with answers. */
const withEvery = <Section extends string>(
    sections: ReadonlyArray<Section>,
    answers: { [S in Section]?: unknown }
) =>
    Object.fromEntries(
        sections.map((section) => [section, answers[section] ?? {}])
    );

export const isWholeFamily = (family: Partial<Family>): boolean =>
    checkFamily(withEvery(SECTION_NAMES, family)).problems.length === 0;

export const isWholeChild = (details: ChildAnswers): boolean =>
    checkChild(withEvery(CHILD_SECTIONS, details)).problems.length === 0;

/** A student record made of the family's details and the child's own. */
export function newStudent(
    family: Partial<Family>,
    details: Partial<ChildDetails>
): Partial<NewStudentDbEntry> {
    const shared: Partial<NewStudentDbEntry> = Object.assign(
        {},
        ...SECTION_NAMES.map((section) => {
            const value = family[section];
            return value && SECTIONS[section].write(value as never);
        })
    );
    return {
        ...shared,
        ...writeChild(details, { ...shared, id: '' }, family.guardians),
    };
}
