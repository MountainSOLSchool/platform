import type { SlingshotGroup } from '@sol/ts/firebase/api-types';

const LONGEST: Record<keyof SlingshotGroup, number> = {
    name: 100,
    email: 200,
    phone: 40,
    organization: 200,
    address: 300,
    questions: 2000,
    videos: 100,
};
const OPTIONAL: (keyof SlingshotGroup)[] = ['questions', 'videos'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Anyone can call this, so only a complete registration gets through. */
export function readGroup(data: unknown): SlingshotGroup | undefined {
    const given = (data ?? {}) as Record<string, unknown>;
    const group = {} as SlingshotGroup;
    for (const field of Object.keys(LONGEST) as (keyof SlingshotGroup)[]) {
        const value = given[field] ?? '';
        if (typeof value !== 'string') return undefined;
        const answer = value.trim();
        const isMissing = !answer && !OPTIONAL.includes(field);
        if (isMissing || answer.length > LONGEST[field]) return undefined;
        // A spreadsheet would run an answer that starts like a formula.
        group[field] = /^[=@-]/.test(answer) ? `'${answer}` : answer;
    }
    return EMAIL.test(group.email) ? group : undefined;
}
