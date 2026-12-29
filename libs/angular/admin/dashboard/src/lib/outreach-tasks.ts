import { schoolDay } from '@sol/classes/domain';
import type {
    OutreachProgress,
    SentInvitation,
} from '@sol/ts/firebase/api-types';
import type { SemesterList } from './dashboard-view';
import {
    addDays,
    firstMeeting,
    isBelowMinimum,
    isFallOrSpring,
    shortDay,
    takesSignUps,
    type StaffClass,
} from './staff-class';

export interface OutreachTask {
    id: string;
    title: string;
    detail: string;
    state: 'late' | 'now' | 'next' | 'done';
    label: string;
    who: string;
    link?: { label: string; path: Array<string>; query?: { from: string } };
    /** Only staff know that it happened, so they say so. */
    mark?: 'Mark as sent' | 'Mark as done';
}

interface OutreachFacts {
    semesters: SemesterList;
    classes: ReadonlyArray<StaffClass>;
    sent: ReadonlyArray<SentInvitation>;
    progress: ReadonlyArray<OutreachProgress>;
}

type Draft = Omit<OutreachTask, 'state' | 'label' | 'who'> & {
    due: string;
    /** What has to happen first. */
    waitsFor?: string;
    /** The portal can see that it's done. */
    isSeenDone?: boolean;
};

const INVITE_DAYS_BEFORE = 7;
const STILL_SHORT_DAYS = 14;
const INVITED_LATELY_DAYS = 14;

/** What staff do through the year to reach families, only while it matters. */
export function outreachTasks(
    facts: OutreachFacts,
    today: string
): Array<OutreachTask> {
    const drafts = [
        ...fallAndSpringClasses(facts, today),
        ...throughTheYear(facts, today),
    ];
    const order = { late: 0, now: 1, next: 2, done: 3 };
    return drafts
        .map((draft) => describe(draft, facts.progress, today))
        .sort((a, b) => order[a.state] - order[b.state]);
}

function describe(
    { due, waitsFor, isSeenDone, ...task }: Draft,
    progress: ReadonlyArray<OutreachProgress>,
    today: string
): OutreachTask {
    const { who = '', isDone = false } =
        progress.find(({ taskId }) => taskId === task.id) ?? {};
    if (isDone || isSeenDone) {
        // Undoing what the portal sees for itself would change nothing.
        const { mark, ...rest } = task;
        return {
            ...rest,
            ...(isDone && !isSeenDone && { mark }),
            who,
            state: 'done',
            label: 'Done',
        };
    }
    if (waitsFor) {
        const { link: _link, mark: _mark, ...rest } = task;
        return { ...rest, who, state: 'next', label: waitsFor };
    }
    return due < today
        ? { ...task, who, state: 'late', label: `Was due ${shortDay(due)}` }
        : { ...task, who, state: 'now', label: `Due ${shortDay(due)}` };
}

function throughTheYear(
    { semesters: list, sent }: OutreachFacts,
    today: string
): Array<Draft> {
    const year = Number(today.slice(0, 4));
    const isBetween = (from: string, to: string) =>
        today >= `${year}-${from}` && today <= `${year}-${to}`;
    const due = (monthAndDay: string) => `${year}-${monthAndDay}`;
    const find = (name: string) =>
        list.semesters.find((semester) => semester.name?.trim() === name);
    const isOpen = (id: string | undefined) =>
        !!id &&
        (id === list.activeSemesterId ||
            list.otherEnrollableSemesterIds.includes(id));

    const summer = find(`Summer ${year}`);
    const lastSummer = find(`Summer ${year - 1}`);
    const fall = find(`Fall ${year}`);
    /** Otherwise a semester named differently would look closed forever. */
    const orMissing = (
        semester: typeof summer,
        name: string,
        detail: string
    ) =>
        semester
            ? detail
            : `There's no semester named "${name}" yet. The name has to match.`;
    const untilOpen = (semester: typeof summer, season: string) =>
        isOpen(semester?.id) ? {} : { waitsFor: `When ${season} opens` };

    const invite = (
        id: string,
        title: string,
        detail: string,
        dueOn: string,
        to: typeof summer,
        from: typeof summer
    ): Array<Draft> =>
        from
            ? [
                  {
                      id,
                      title,
                      detail,
                      due: dueOn,
                      ...(to && {
                          link: {
                              label: 'See invitation',
                              path: ['/admin/invite', to.id],
                              query: { from: from.id },
                          },
                          isSeenDone: sent.some(
                              ({ semesterId, fromSemesterId }) =>
                                  semesterId === to.id &&
                                  fromSemesterId === from.id
                          ),
                      }),
                  },
              ]
            : [];

    return [
        ...(isBetween('01-01', '03-01')
            ? [
                  {
                      id: `open-summer-${year}`,
                      title: 'Open summer sign-ups',
                      detail: orMissing(
                          summer,
                          `Summer ${year}`,
                          'This checks itself off once families can enroll.'
                      ),
                      due: due('02-05'),
                      isSeenDone: isOpen(summer?.id),
                      link: {
                          label: 'Manage Classes',
                          path: ['/admin/classes/management'],
                      },
                  },
                  ...invite(
                      `invite-last-summer-${year}`,
                      "Invite last summer's families",
                      'The families are picked and the email is ready to check.',
                      due('02-12'),
                      summer,
                      lastSummer
                  ).map((task) => ({
                      ...task,
                      ...untilOpen(summer, 'summer'),
                  })),
                  {
                      id: `newsletter-spring-summer-${year}`,
                      title: 'Newsletter: spring and summer',
                      detail: 'Say that spring and summer are open, with news and a photo.',
                      due: due('02-12'),
                      mark: 'Mark as sent' as const,
                      ...untilOpen(summer, 'summer'),
                  },
              ]
            : []),
        ...(isBetween('03-01', '05-15')
            ? [
                  {
                      id: `fliers-summer-${year}`,
                      title: 'Hand out summer fliers',
                      detail: 'At pickup and at spring events. One for younger children and one for older ones.',
                      due: due('04-15'),
                      mark: 'Mark as done' as const,
                  },
              ]
            : []),
        ...(isBetween('03-15', '04-10')
            ? [
                  {
                      id: `newsletter-camps-${year}`,
                      title: 'Newsletter: summer camps with room',
                      detail: 'Send it before any earlybird discount ends.',
                      due: due('03-25'),
                      mark: 'Mark as sent' as const,
                  },
              ]
            : []),
        ...(isBetween('07-25', '09-10')
            ? [
                  {
                      id: `newsletter-fall-${year}`,
                      title: 'Newsletter: fall',
                      detail: orMissing(
                          fall,
                          `Fall ${year}`,
                          'Say that fall is open, with news and a photo from summer.'
                      ),
                      due: due('08-08'),
                      mark: 'Mark as sent' as const,
                      ...untilOpen(fall, 'fall'),
                  },
                  ...invite(
                      `invite-summer-to-fall-${year}`,
                      'Invite summer families to fall',
                      'Many summer families have never tried an after-school class.',
                      due('08-15'),
                      fall,
                      summer
                  ).map((task) => ({ ...task, ...untilOpen(fall, 'fall') })),
              ]
            : []),
        ...(isBetween('11-08', '12-15')
            ? [
                  {
                      id: `newsletter-winter-${year}`,
                      title: 'Newsletter: winter',
                      detail: 'List the winter classes, with news and a photo from fall.',
                      due: due('11-18'),
                      mark: 'Mark as sent' as const,
                  },
              ]
            : []),
    ];
}

/**
 * Most fall and spring classes are below their minimum until the last week,
 * then fill. So staff get a planned invitation instead of a warning.
 */
function fallAndSpringClasses(
    { semesters, classes, sent }: OutreachFacts,
    today: string
): Array<Draft> {
    const short = classes
        .filter((c) => isBelowMinimum(c) && isFallOrSpring(firstMeeting(c)))
        .sort((a, b) => firstMeeting(a).localeCompare(firstMeeting(b)));
    return [...new Set(short.map(({ semesterId }) => semesterId))].flatMap(
        (semesterId): Array<Draft> => {
            const name =
                semesters.semesters.find(({ id }) => id === semesterId)?.name ??
                'these';
            const inSemester = short.filter((c) => c.semesterId === semesterId);
            const soon = inSemester.filter(
                (c) =>
                    takesSignUps(c, today) &&
                    firstMeeting(c) > today &&
                    firstMeeting(c) <= addDays(today, INVITE_DAYS_BEFORE)
            );
            const started = inSemester.filter(
                (c) =>
                    firstMeeting(c) <= today &&
                    firstMeeting(c) >= addDays(today, -STILL_SHORT_DAYS) &&
                    c.lastDay >= today
            );
            return [
                ...(soon.length
                    ? [
                          {
                              id: `invite-${semesterId}`,
                              title: `Invite families to ${name} classes`,
                              detail: `${soon.length === 1 ? '1 class is' : `${soon.length} classes are`} below the minimum. That's normal now, since most fill in the last week.`,
                              due: addDays(firstMeeting(soon[0]), -1),
                              link: {
                                  label: 'Invite families',
                                  path: ['/admin/invite', semesterId],
                              },
                              isSeenDone: sent.some(
                                  (invitation) =>
                                      invitation.semesterId === semesterId &&
                                      !invitation.fromSemesterId &&
                                      schoolDay(
                                          Date.parse(invitation.sentAt)
                                      ) >= addDays(today, -INVITED_LATELY_DAYS)
                              ),
                          },
                      ]
                    : []),
                ...(started.length
                    ? [
                          {
                              id: `short-${semesterId}`,
                              title: 'Decide on classes that are still short',
                              detail: new Intl.ListFormat('en-US').format(
                                  started.map(
                                      (c) =>
                                          `${c.name} (${c.enrolledCount} of at least ${c.minStudentSize})`
                                  )
                              ),
                              due: addDays(
                                  firstMeeting(started[0]),
                                  INVITE_DAYS_BEFORE
                              ),
                              link: {
                                  label: 'Manage Classes',
                                  path: ['/admin/classes/management'],
                              },
                              mark: 'Mark as done' as const,
                          },
                      ]
                    : []),
            ];
        }
    );
}
