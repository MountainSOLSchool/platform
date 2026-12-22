import type { PermissionWording } from '../models/permission.interface';
import { asFields, Checks, FamilyProblem } from './checks';

const LONGEST_TEXT = 30_000;
const MOST_POINTS = 10;

/** A signature is a typed first and last name. */
export function checkSignature(typed: unknown): {
    name: string;
    problems: Array<FamilyProblem>;
} {
    const checks = new Checks();
    const name = checks
        .text({ name: typed }, 'name', 'signature')
        .replace(/\s+/g, ' ');
    if (name && !name.includes(' ')) {
        checks.problems.push({
            field: 'signature.name',
            message: 'Type your first and last name',
        });
    }
    return { name, problems: checks.problems };
}

export function checkWording(wording: unknown): {
    wording: PermissionWording;
    problems: Array<FamilyProblem>;
} {
    const checks = new Checks();
    const fields = asFields(wording);
    const points = Array.isArray(fields['summary']) ? fields['summary'] : [];
    if (points.length === 0 || points.length > MOST_POINTS) {
        checks.problems.push({
            field: 'wording.summary',
            message: `Enter from 1 to ${MOST_POINTS} points`,
        });
    }
    return {
        wording: {
            title: checks.text(fields, 'title', 'wording'),
            summary: points
                .slice(0, MOST_POINTS)
                .map((point, index) =>
                    checks.text({ [index]: point }, `${index}`, 'summary')
                ),
            text: checks.text(fields, 'text', 'wording', {
                longest: LONGEST_TEXT,
            }),
        },
        problems: checks.problems,
    };
}

/** The full text, ready to show. */
export const paragraphsOf = (text: string): Array<string> =>
    text
        .split(/\n\s*\n/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean);
