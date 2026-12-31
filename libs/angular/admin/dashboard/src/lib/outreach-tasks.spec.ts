import { makeClass } from './make-class.test-helper';
import { outreachTasks } from './outreach-tasks';

const semesters = (...open: Array<string>) => ({
    semesters: ['Summer 2026', 'Fall 2026', 'Summer 2027', 'Fall 2027'].map(
        (name) => ({
            id: name.replace(' ', '').toLowerCase(),
            name,
            archived: false,
        })
    ),
    activeSemesterId: open[0],
    otherEnrollableSemesterIds: open.slice(1),
});

type Facts = Parameters<typeof outreachTasks>[0];
const on = (today: string, facts: Partial<Facts> = {}) =>
    outreachTasks(
        {
            semesters: semesters('fall2026'),
            classes: [],
            sent: [],
            progress: [],
            ...facts,
        },
        today
    );
const states = (tasks: ReturnType<typeof on>) =>
    Object.fromEntries(tasks.map(({ id, state }) => [id, state]));

describe('through the year', () => {
    it('waits to tell families until summer opens', () => {
        expect(states(on('2027-01-20'))).toEqual({
            'open-summer-2027': 'now',
            'invite-last-summer-2027': 'next',
            'newsletter-spring-summer-2027': 'next',
        });
        const [, invite] = on('2027-01-20');
        expect(invite.link).toBeUndefined();
        expect(invite.mark).toBeUndefined();
    });

    it('sees for itself that summer opened', () => {
        const tasks = on('2027-02-08', { semesters: semesters('summer2027') });
        expect(states(tasks)).toEqual({
            'invite-last-summer-2027': 'now',
            'newsletter-spring-summer-2027': 'now',
            'open-summer-2027': 'done',
        });
        expect(tasks[0].link).toMatchObject({
            path: ['/admin/invite', 'summer2027'],
            query: { from: 'summer2026' },
        });
    });

    it('says when something is late, and puts it first', () => {
        const [first] = on('2027-02-08');
        expect(first).toMatchObject({
            id: 'open-summer-2027',
            state: 'late',
            label: 'Was due Feb 5',
        });
    });

    it("counts only an invitation to last summer's families", () => {
        const invited = (fromSemesterId?: string) =>
            states(
                on('2027-02-08', {
                    semesters: semesters('summer2027'),
                    sent: [
                        {
                            semesterId: 'summer2027',
                            fromSemesterId,
                            families: 3,
                            sentAt: '2027-02-07T15:00:00Z',
                        },
                    ],
                })
            )['invite-last-summer-2027'];
        expect(invited('summer2026')).toBe('done');
        expect(invited()).toBe('now');
    });

    it('invites summer families once fall opens', () => {
        expect(
            states(on('2027-08-01', { semesters: semesters('fall2027') }))
        ).toEqual({
            'newsletter-fall-2027': 'now',
            'invite-summer-to-fall-2027': 'now',
        });
    });

    it("leaves out an invitation when last summer isn't there", () => {
        const { semesters: all, ...rest } = semesters();
        const list = {
            ...rest,
            semesters: all.filter(({ id }) => id !== 'summer2026'),
        };
        expect(
            states(on('2027-01-20', { semesters: list }))
        ).not.toHaveProperty('invite-last-summer-2027');
    });

    it("says when it can't find the semester by name", () => {
        const none = { semesters: [], otherEnrollableSemesterIds: [] };
        for (const [day, name] of [
            ['2027-01-20', 'Summer 2027'],
            ['2027-08-01', 'Fall 2027'],
        ]) {
            expect(on(day, { semesters: none })[0].detail).toContain(
                `no semester named "${name}"`
            );
        }
    });

    it('remembers who does it and that it was done, and can undo it', () => {
        const [task] = on('2027-11-10', {
            progress: [
                {
                    taskId: 'newsletter-winter-2027',
                    who: 'Robin',
                    isDone: true,
                },
            ],
        });
        expect(task).toMatchObject({
            who: 'Robin',
            state: 'done',
            mark: 'Mark as sent',
        });
    });

    it.each(['2026-12-28', '2027-06-20', '2027-10-01'])(
        'asks for nothing on %s',
        (day) => expect(on(day)).toEqual([])
    );
});

describe('fall and spring classes', () => {
    const fall = (change: Parameters<typeof makeClass>[0] = {}) =>
        makeClass({
            semesterId: 'fall2027',
            firstDay: '2027-08-31',
            lastDay: '2027-11-23',
            signUpsClose: '',
            enrolledCount: 2,
            ...change,
        });
    const FALL = { semesters: semesters('fall2027') };
    const DONE_EARLIER = [
        'newsletter-fall-2027',
        'invite-summer-to-fall-2027',
    ].map((taskId) => ({ taskId, who: '', isDone: true }));
    const active = (today: string, facts: Partial<Facts>) =>
        on(today, { ...FALL, progress: DONE_EARLIER, ...facts }).filter(
            ({ state }) => state !== 'done'
        );

    it('plans an invitation the week before', () => {
        const classes = [fall(), fall({ id: 'b', enrolledCount: 9 })];
        expect(active('2027-08-23', { classes })).toEqual([]);
        expect(active('2027-08-24', { classes })).toMatchObject([
            {
                title: 'Invite families to Fall 2027 classes',
                label: 'Due Aug 30',
                link: { path: ['/admin/invite', 'fall2027'] },
            },
        ]);
        expect(active('2027-08-24', { classes })[0].detail).toMatch(/^1 class/);
    });

    it('is done once families were invited', () => {
        const sent = [
            {
                semesterId: 'fall2027',
                families: 3,
                sentAt: '2027-08-25T15:00:00Z',
            },
        ];
        expect(active('2027-08-26', { classes: [fall()], sent })).toEqual([]);
    });

    it('asks staff to decide once classes start short', () => {
        const classes = [fall()];
        expect(active('2027-09-02', { classes })).toMatchObject([
            {
                id: 'short-fall2027',
                detail: 'Forest Explorers (2 of at least 5)',
                label: 'Due Sep 7',
            },
        ]);
        expect(active('2027-09-20', { classes })).toEqual([]);
    });

    it('leaves winter to the warning', () => {
        expect(
            on('2026-12-28', {
                classes: [
                    makeClass({ enrolledCount: 0, firstDay: '2027-01-04' }),
                ],
            })
        ).toEqual([]);
    });
});
