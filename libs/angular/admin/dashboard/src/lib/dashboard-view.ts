import { describeDays, money, schoolDay } from '@sol/classes/domain';
import type { SemesterEnrollment } from '@sol/classes/domain';
import type { FamilyCheck, SentInvitation } from '@sol/ts/firebase/api-types';
import {
    addDays,
    classTimes,
    firstMeeting,
    hasFewSignUps,
    hasUnclearDays,
    isTaught,
    meetsOn,
    shortDay,
    takesSignUps,
    type StaffClass,
} from './staff-class';

const plural = (count: number, one: string, many = `${one}s`) =>
    `${count} ${count === 1 ? one : many}`;

export const describeChildren = (count: number) =>
    plural(count, 'child', 'children');

export interface SemesterList {
    semesters: Array<{ id: string; name?: string; archived: boolean }>;
    activeSemesterId?: string;
    otherEnrollableSemesterIds: Array<string>;
}

/**
 * Sign-ups move on to the next semester while this one is still being taught,
 * so the open ones aren't enough. Semesters are named like "Fall 2026", and a
 * winter one can carry the year it started in.
 */
export function semestersToShow(
    { semesters, activeSemesterId, otherEnrollableSemesterIds }: SemesterList,
    today: string
): Array<string> {
    const [year, month] = today.split('-').map(Number);
    const years = [year, year + 1, ...(month <= 3 ? [year - 1] : [])];
    const open = [activeSemesterId, ...otherEnrollableSemesterIds];
    return semesters
        .filter(
            ({ id, name = '', archived }) =>
                open.includes(id) ||
                (!archived && years.some((y) => name.includes(String(y))))
        )
        .map(({ id }) => id);
}

const byTime = (a: StaffClass, b: StaffClass) => {
    const [first, second] = [a, b].map((c) => classTimes(c.dailyTimes).order);
    return first === second ? a.name.localeCompare(b.name) : first - second;
};

const byStart = (a: StaffClass, b: StaffClass) =>
    firstMeeting(a).localeCompare(firstMeeting(b));

export const classesOn = (
    classes: ReadonlyArray<StaffClass>,
    day: string
): Array<StaffClass> =>
    classes.filter((c) => isTaught(c) && meetsOn(c, day)).sort(byTime);

export interface ClassDay {
    day: string;
    classes: Array<StaffClass>;
}

/** The six days after today that have classes. */
export const daysAhead = (
    classes: ReadonlyArray<StaffClass>,
    today: string
): Array<ClassDay> =>
    [1, 2, 3, 4, 5, 6]
        .map((count) => addDays(today, count))
        .map((day) => ({ day, classes: classesOn(classes, day) }))
        .filter(({ classes: those }) => those.length > 0);

export function nextToStart(
    classes: ReadonlyArray<StaffClass>,
    today: string
): StaffClass | undefined {
    return classes
        .filter((c) => isTaught(c) && firstMeeting(c) > today)
        .sort(byStart)[0];
}

export interface Fill {
    id: string;
    semesterId: string;
    name: string;
    count: string;
    /** Undefined when there's no limit to fill up to. */
    percent?: number;
    note?: { text: string; look: 'full' | 'few' | 'quiet' };
    detail: string;
}

const missing = ({ enrolledCount, minStudentSize }: StaffClass) =>
    Math.max(0, minStudentSize - enrolledCount);

/** Ones families can still join come first, soonest to start. */
export function fillsOf(
    classes: ReadonlyArray<StaffClass>,
    today: string
): Array<Fill> {
    const isClosed = (c: StaffClass) =>
        c.pausedForEnrollment || (!!c.signUpsClose && c.signUpsClose < today);
    return classes
        .filter((c) => isTaught(c) && (!c.lastDay || c.lastDay >= today))
        .sort(
            (a, b) =>
                Number(isClosed(a)) - Number(isClosed(b)) ||
                byStart(a, b) ||
                a.name.localeCompare(b.name)
        )
        .map((c) => ({
            id: c.id,
            semesterId: c.semesterId,
            name: c.name,
            count: c.maxStudentSize
                ? `${c.enrolledCount} of ${c.maxStudentSize}`
                : `${c.enrolledCount} enrolled`,
            ...(c.maxStudentSize && {
                percent: Math.min(
                    100,
                    Math.round((100 * c.enrolledCount) / c.maxStudentSize)
                ),
            }),
            ...noteOn(c, today),
            detail: describeFill(c, today),
        }));
}

function noteOn(c: StaffClass, today: string): Pick<Fill, 'note'> {
    if (c.maxStudentSize && c.enrolledCount >= c.maxStudentSize) {
        return { note: { text: 'Full', look: 'full' } };
    }
    if (!c.live) return { note: { text: 'Draft', look: 'quiet' } };
    if (missing(c) && firstMeeting(c) > today) {
        return { note: { text: `Needs ${missing(c)} more`, look: 'few' } };
    }
    return c.pausedForEnrollment
        ? { note: { text: 'Paused', look: 'quiet' } }
        : {};
}

function describeFill(c: StaffClass, today: string): string {
    if (!c.firstDay) return 'No dates yet';
    const start = firstMeeting(c);
    const when =
        c.firstDay === c.lastDay
            ? [shortDay(c.firstDay)]
            : [
                  describeDays(c.weekday),
                  `${start <= today ? 'started' : 'starts'} ${shortDay(start)}`,
              ];
    const signUps =
        c.signUpsClose && c.live && !c.pausedForEnrollment
            ? c.signUpsClose >= today
                ? `sign-ups close ${shortDay(c.signUpsClose)}`
                : 'sign-ups closed'
            : '';
    return [...when, signUps].filter(Boolean).join(' · ');
}

export interface Concern {
    id: string;
    label: string;
    look: 'late' | 'few' | 'quiet';
    text: string;
    action: string;
    path: Array<string>;
    query?: Record<string, string>;
    /** Staff have done their part, so it isn't counted. */
    isHandled?: boolean;
}

const DRAFT_DAYS = 42;

export function lateChecks(
    checks: ReadonlyArray<FamilyCheck>,
    today: string
): Array<Concern> {
    const late = checks.filter((c) => !c.received && c.dueOn < today);
    if (!late.length) return [];
    const [{ payerName, email, dueOn }] = late;
    const owed = money(late.reduce((sum, { amount }) => sum + amount, 0));
    return [
        {
            id: 'checks',
            look: 'late',
            action: 'Open Checks',
            path: ['/admin/checks'],
            ...(late.length === 1
                ? {
                      label: 'Check is late',
                      text: `${payerName || email} · ${owed} · due ${shortDay(dueOn)}`,
                  }
                : {
                      label: 'Checks are late',
                      text: `${late.length} checks · ${owed} in all`,
                  }),
        },
    ];
}

const INVITED_LATELY_DAYS = 14;

/** One for the semester, since one email invites families to all of them. */
function fewSignUps(
    classes: ReadonlyArray<StaffClass>,
    sent: ReadonlyArray<SentInvitation>,
    today: string
): Concern {
    const [first] = classes;
    const starts = shortDay(firstMeeting(first));
    const text =
        classes.length === 1
            ? `${first.name} has ${first.enrolledCount} of at least ${first.minStudentSize}, and starts ${starts}.`
            : `${list(classes.map(({ name }) => name))} need more children. The first starts ${starts}.`;
    const sentAt = sent.find(
        ({ semesterId, fromSemesterId }) =>
            semesterId === first.semesterId && !fromSemesterId
    )?.sentAt;
    const sentOn = sentAt && schoolDay(Date.parse(sentAt));
    const common = {
        id: `few-${first.semesterId}`,
        path: ['/admin/invite', first.semesterId],
    };
    return sentOn && sentOn >= addDays(today, -INVITED_LATELY_DAYS)
        ? {
              ...common,
              look: 'quiet',
              label: 'Families invited',
              text: `${text} Families were invited ${shortDay(sentOn)}.`,
              action: 'See invitation',
              isHandled: true,
          }
        : {
              ...common,
              look: 'few',
              label: 'Few sign-ups',
              text,
              action: 'Invite families',
          };
}

export function classConcerns(
    classes: ReadonlyArray<StaffClass>,
    today: string,
    sent: ReadonlyArray<SentInvitation> = []
): Array<Concern> {
    const startsWithin = (c: StaffClass, days: number) =>
        firstMeeting(c) > today && firstMeeting(c) <= addDays(today, days);
    const sorted = classes.filter((c) => !c.forInformationOnly).sort(byStart);
    const isInvitable = (c: StaffClass) =>
        hasFewSignUps(c, today) && takesSignUps(c, today);
    return sorted.flatMap((c): Array<Concern> => {
        const concern = {
            action: 'Edit class',
            path: ['/admin/classes/management/edit', c.id],
            query: { semesterId: c.semesterId },
        };
        const starts = `starts ${shortDay(firstMeeting(c) || today)}`;
        if (
            isTaught(c) &&
            hasUnclearDays(c) &&
            (!c.lastDay || c.lastDay >= today)
        ) {
            return [
                {
                    ...concern,
                    id: `days-${c.id}`,
                    look: 'few',
                    label: 'Days are unclear',
                    text: `${c.name} can't be shown on the days it meets. Check its dates and days.`,
                },
            ];
        }
        if (!isTaught(c) && startsWithin(c, DRAFT_DAYS)) {
            return [
                {
                    ...concern,
                    id: `draft-${c.id}`,
                    look: 'quiet',
                    label: 'Still a draft',
                    text: `${c.name} ${starts}. Families can't see it yet.`,
                },
            ];
        }
        if (isInvitable(c)) {
            const together = sorted.filter(
                (other) =>
                    other.semesterId === c.semesterId &&
                    isInvitable(other) &&
                    !hasUnclearDays(other)
            );
            return together[0] === c ? [fewSignUps(together, sent, today)] : [];
        }
        // Nobody can sign up, so there's nothing to invite them to.
        if (hasFewSignUps(c, today)) {
            return [
                {
                    ...concern,
                    id: `few-${c.id}`,
                    look: 'few',
                    label: 'Few sign-ups',
                    text: `${c.name} has ${c.enrolledCount} of at least ${c.minStudentSize}, and ${starts}.`,
                },
            ];
        }
        return [];
    });
}

export interface NewEnrollment {
    id: string;
    children: string;
    classes: string;
    isCheckDue: boolean;
    when: string;
}

const HOW_MANY_NEW = 5;
const list = (words: Iterable<string>) =>
    new Intl.ListFormat('en-US').format(new Set(words));

/** Newest first, with children enrolled together on one line. */
export function newestEnrollments(
    enrollments: ReadonlyArray<SemesterEnrollment>,
    today: string,
    dayOf: (ms: number) => string
): Array<NewEnrollment> {
    const families = new Map<string, Array<SemesterEnrollment>>();
    for (const enrollment of [...enrollments]
        .filter(({ status }) => status !== 'revoked')
        .sort((a, b) => b.timestamp._seconds - a.timestamp._seconds)) {
        const key = enrollment.checkoutId ?? enrollment.id;
        const family = families.get(key);
        if (family) family.push(enrollment);
        else if (families.size < HOW_MANY_NEW) families.set(key, [enrollment]);
    }
    return [...families].map(([id, family]) => ({
        id,
        children: list(family.map(({ studentName }) => studentName)),
        classes: list(family.flatMap(({ classNames }) => classNames ?? [])),
        isCheckDue: family.some(({ check }) => check && !check.receivedOn),
        when: describePast(dayOf(family[0].timestamp._seconds * 1000), today),
    }));
}

const describePast = (day: string, today: string) =>
    day === today
        ? 'Today'
        : day === addDays(today, -1)
          ? 'Yesterday'
          : shortDay(day);

export function describeToday(
    classCount: number,
    concernCount: number | undefined
): string {
    return [
        classCount
            ? `${plural(classCount, 'class', 'classes')} today`
            : 'No classes today',
        ...(concernCount
            ? [
                  concernCount === 1
                      ? '1 thing needs attention'
                      : `${concernCount} things need attention`,
              ]
            : []),
    ].join(' · ');
}
