import { describeDays, describeGrades } from '@sol/classes/domain';
import {
    addDays,
    firstMeeting,
    shortDay,
    type StaffClass,
} from './staff-class';

const CLASSES_PAGE = 'https://my.mountainsol.org/our-classes';
const LONGEST_DESCRIPTION = 260;

export interface InvitationEmail {
    subject: string;
    text: string;
}

/** Staff can change every word. The classes speak for themselves in it. */
export function writeInvitation(
    classes: ReadonlyArray<StaffClass>,
    semesterName: string,
    mailingAddress: string,
    today: string,
    /** Sign-ups just opened, so it lists every class, briefly. */
    isOpening = false
): InvitationEmail {
    const start = isOpening
        ? `${semesterName} sign-ups are open`
        : `${semesterName} classes ${describeStart(classes, today)}`;
    return {
        subject: `Mountain SOL ${start}!`,
        text: [
            'Greetings, Mountain SOL families!',
            isOpening
                ? `${start}! Here are our classes:`
                : `${start}, and there is still room in:`,
            ...classes.map((c) =>
                isOpening ? nameAndTimes(c) : describeClass(c)
            ),
            `See our classes and sign up: ${CLASSES_PAGE}`,
            "If you'd rather not get class news, reply to this email and we'll take you off the list.",
            `Mountain SOL School\n${mailingAddress || '[our mailing address]'}`,
        ].join('\n\n'),
    };
}

const nameAndTimes = (c: StaffClass): string =>
    [
        c.name,
        `${[describeDays(c.weekday), c.dailyTimes, `starting ${shortDay(firstMeeting(c))}`].filter(Boolean).join(', ')}. ${describeGrades(c)}.`,
    ].join('\n');

const describeClass = (c: StaffClass): string =>
    [nameAndTimes(c), firstSentences(plainText(c.description))]
        .filter(Boolean)
        .join('\n');

function describeStart(
    classes: ReadonlyArray<StaffClass>,
    today: string
): string {
    const weeks = new Set(classes.map((c) => mondayOf(firstMeeting(c))));
    if (weeks.has(mondayOf(today))) return 'start this week';
    if (weeks.size > 1) return 'start soon';
    return weeks.has(addDays(mondayOf(today), 7))
        ? 'start next week'
        : `start the week of ${shortDay([...weeks][0])}`;
}

const mondayOf = (day: string): string =>
    addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));

/** Staff write descriptions in Markdown, which Gmail would show as symbols. */
const plainText = (description: string): string =>
    description
        .replace(/<[^>]*>/g, ' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/^\s*(#+|[-*+>]|\d+\.)\s+/gm, '')
        .replace(/[*_`]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

/** Whole sentences, so nobody's words are cut off partway. */
function firstSentences(text: string): string {
    const sentences = text.match(/[^.!?]+[.!?]+["')]*\s*|[^.!?]+$/g) ?? [];
    let kept = '';
    for (const sentence of sentences) {
        if (kept && (kept + sentence).trim().length > LONGEST_DESCRIPTION) {
            break;
        }
        kept += sentence;
    }
    return kept.trim();
}
