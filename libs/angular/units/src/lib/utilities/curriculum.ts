import type { PathSummary, UnitSummary } from '@sol/ts/firebase/api-types';
import type { OakPath } from '../drawing/oak-drawing';

// The website reads the curriculum by these same rules, in its theme's
// inc/curriculum.php. Change them in both places.

/** "Fire 1.2: Wet fires" is "Wet fires" to a family. */
export const unitTitle = (name: string): string =>
    name
        .trim()
        .replace(/^[A-Za-z]+(?: [A-Za-z]+)*? \d+(?:\.\d+)*[:.]?\s+/, '')
        .trim();

export const pathTitle = (name: string): string =>
    name === 'Stewardship' ? 'Steward' : name;

export const choiceTitle = (name: string): string =>
    name.replace(/ elective$/i, '').trim();

const isStaffNote = (text: string): boolean =>
    /description needed/i.test(text) || /^Teachers:|^We should not/.test(text);

/** The opening of a unit's description, or nothing if it's a note to staff. */
export function unitLead(description: string | undefined): string {
    const text = (description ?? '')
        .replace(/\*/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    if (!text || isStaffNote(text)) return '';

    const isList = /^[-•]/.test(text);
    const [first, second] = text
        .split(isList ? /(?:^|\s)[-•]\s+(?=[A-Z0-9“"])/ : /(?<=[.!?])\s+/)
        .map((part) => part.trim())
        .filter((part) => part && !part.endsWith(':'));
    if (!first) return '';

    const end = (part: string) => (/[.!?]$/.test(part) ? part : `${part}.`);
    const fits = second && (first + second).length < (isList ? 125 : 110);
    const lead = fits ? `${end(first)} ${end(second)}` : end(first);
    return lead[0].toUpperCase() + lead.slice(1);
}

/** Each path with its skill groups, as the oak draws them. */
export function toOakPaths(
    paths: ReadonlyArray<PathSummary>,
    units: Readonly<Record<string, UnitSummary>>
): Array<OakPath> {
    return paths.map(({ name, unitIds, electives }) => {
        const choices = new Set(electives.flatMap(({ unitIds }) => unitIds));
        const groups = new Map<string, Array<string>>();
        unitIds
            .filter((id) => units[id] && !choices.has(id))
            .forEach((id) => {
                const category = units[id].category || 'more';
                const group = category[0].toUpperCase() + category.slice(1);
                groups.set(group, [...(groups.get(group) ?? []), id]);
            });
        return {
            name,
            groups: [...groups].map(([name, units]) => ({ name, units })),
            choices: electives.map(({ name }) => name),
        };
    });
}
