import type { SemesterEnrollment } from '@sol/classes/domain';
import type { FamilyCheck } from '@sol/ts/firebase/api-types';
import {
    classConcerns,
    classesOn,
    daysAhead,
    describeToday,
    fillsOf,
    lateChecks,
    newestEnrollments,
    nextToStart,
    semestersToShow,
} from './dashboard-view';
import { makeClass } from './make-class.test-helper';

const TODAY = '2027-02-09';

describe('semestersToShow', () => {
    const semester = (id: string, name: string, archived = false) => ({
        id,
        name,
        archived,
    });
    const list = {
        semesters: [
            semester('spring', 'Spring 2027'),
            semester('winter', 'Winter 2027'),
            semester('fall', 'Fall 2026'),
            semester('old', 'Fall 2024'),
            semester('hidden', 'Winter 2027 test', true),
            semester('camps', 'Camps'),
        ],
        activeSemesterId: 'spring',
        otherEnrollableSemesterIds: ['camps'],
    };

    it('keeps one still being taught after sign-ups move on', () => {
        expect(semestersToShow(list, '2027-04-01')).toEqual([
            'spring',
            'winter',
            'camps',
        ]);
    });

    it('looks back a year in winter', () => {
        expect(semestersToShow(list, '2027-01-05')).toContain('fall');
    });
});

describe('classesOn', () => {
    it('sorts by time of day', () => {
        const names = classesOn(
            [
                makeClass({ name: 'Late', dailyTimes: '4-5:30pm' }),
                makeClass({ name: 'Early', dailyTimes: '9am-12pm' }),
                makeClass({ name: 'Noon', dailyTimes: '12pm-2pm' }),
            ],
            TODAY
        ).map(({ name }) => name);
        expect(names).toEqual(['Early', 'Noon', 'Late']);
    });

    it('leaves out drafts, unless children are already in them', () => {
        const draft = makeClass({ live: false });
        expect(classesOn([draft], TODAY)).toHaveLength(1);
        expect(classesOn([{ ...draft, enrolledCount: 0 }], TODAY)).toEqual([]);
    });
});

it('lists the next six days that have classes, but not today', () => {
    const days = daysAhead(
        [makeClass(), makeClass({ id: 'creek', weekday: 'Th, M' })],
        TODAY
    ).map(({ day }) => day);
    expect(days).toEqual(['2027-02-11', '2027-02-15']);
});

describe('fillsOf', () => {
    it('puts classes families can still join first', () => {
        const fills = fillsOf(
            [
                makeClass(),
                makeClass({
                    id: 'tracks',
                    name: 'Animal Trackers',
                    weekday: 'Sa',
                    firstDay: '2027-02-20',
                    signUpsClose: '2027-02-17',
                    enrolledCount: 2,
                }),
                makeClass({ id: 'over', lastDay: '2027-02-08' }),
            ],
            TODAY
        );
        expect(fills).toEqual([
            {
                id: 'tracks',
                semesterId: 'winter2027',
                name: 'Animal Trackers',
                count: '2 of 12',
                percent: 17,
                note: { text: 'Needs 3 more', look: 'few' },
                detail: 'Saturdays · starts Feb 20 · sign-ups close Feb 17',
            },
            {
                id: 'forest',
                semesterId: 'winter2027',
                name: 'Forest Explorers',
                count: '9 of 12',
                percent: 75,
                detail: 'Tuesdays · started Jan 12 · sign-ups closed',
            },
        ]);
    });

    it('has no bar without a limit', () => {
        const [fill] = fillsOf([makeClass({ maxStudentSize: 0 })], TODAY);
        expect(fill.count).toBe('9 enrolled');
        expect(fill).not.toHaveProperty('percent');
        expect(fill).not.toHaveProperty('note');
    });

    it('never fills past the end', () => {
        const [fill] = fillsOf(
            [makeClass({ enrolledCount: 14, pausedForEnrollment: true })],
            TODAY
        );
        expect(fill).toMatchObject({ percent: 100, note: { text: 'Full' } });
    });
});

describe('what needs attention', () => {
    const check = (change: Partial<FamilyCheck> = {}): FamilyCheck => ({
        checkoutId: 'co-1',
        amount: 180,
        returned: 0,
        enrolledAt: '',
        dueOn: '2027-02-05',
        payerName: 'Dana Cedar',
        email: 'dana@test.com',
        children: [],
        ...change,
    });

    it('names a late check, and counts several', () => {
        expect(lateChecks([check()], TODAY)[0].text).toBe(
            'Dana Cedar · $180 · due Feb 5'
        );
        expect(lateChecks([check(), check()], TODAY)[0].text).toBe(
            '2 checks · $360 in all'
        );
    });

    it('is happy with checks due today or already here', () => {
        const received = { on: '2027-02-06', by: 'staff@test.com' };
        expect(
            lateChecks([check({ dueOn: TODAY }), check({ received })], TODAY)
        ).toEqual([]);
    });

    const labels = (change: Parameters<typeof makeClass>[0]) =>
        classConcerns([makeClass(change)], TODAY).map(({ label }) => label);

    it('flags few sign-ups shortly before the first day', () => {
        const few = { enrolledCount: 2, firstDay: '2027-02-10' };
        expect(labels(few)).toEqual(['Few sign-ups']);
        expect(labels({ ...few, enrolledCount: 5 })).toEqual([]);
        expect(labels({ ...few, minStudentSize: 0 })).toEqual([]);
        expect(labels({ ...few, firstDay: '2027-03-20' })).toEqual([]);
        expect(labels({ ...few, firstDay: TODAY })).toEqual([]);
    });

    it.each([
        ['winter', '2027-01-05', '2026-12-15'],
        ['spring', '2027-03-09', '2027-03-02'],
        ['summer', '2027-06-15', '2027-05-25'],
        ['fall', '2027-08-31', '2027-08-24'],
    ])('waits until %s is close', (_season, firstDay, flaggedFrom) => {
        const few = makeClass({
            enrolledCount: 2,
            firstDay,
            lastDay: '2027-12-01',
            signUpsClose: '',
        });
        const dayBefore = new Date(`${flaggedFrom}T12:00:00Z`);
        dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
        expect(classConcerns([few], flaggedFrom)).toHaveLength(1);
        expect(
            classConcerns([few], dayBefore.toISOString().slice(0, 10))
        ).toEqual([]);
    });

    describe('inviting families', () => {
        const day = '2026-12-28';
        const few = (
            id: string,
            change: Parameters<typeof makeClass>[0] = {}
        ) =>
            makeClass({
                id,
                name: id,
                enrolledCount: 0,
                firstDay: '2027-01-04',
                ...change,
            });

        it('asks once for all of a semester', () => {
            expect(
                classConcerns(
                    [
                        few('Trees'),
                        few('Cooking'),
                        few('Clay', { semesterId: 'b' }),
                    ],
                    day
                )
            ).toMatchObject([
                {
                    text: 'Trees and Cooking need more children. The first starts Jan 5.',
                    path: ['/admin/invite', 'winter2027'],
                },
                { path: ['/admin/invite', 'b'] },
            ]);
        });

        it("doesn't invite families to a class they can't join", () => {
            for (const change of [
                { pausedForEnrollment: true },
                { signUpsClose: '2026-12-27' },
            ]) {
                expect(
                    classConcerns([few('Trees', change)], day)
                ).toMatchObject([
                    { label: 'Few sign-ups', action: 'Edit class' },
                ]);
            }
        });

        it('rests for two weeks after families are invited', () => {
            const sentOn = (sentAt: string) =>
                classConcerns([few('Trees')], day, [
                    { semesterId: 'winter2027', families: 3, sentAt },
                ])[0];
            expect(sentOn('2026-12-28T15:00:00Z')).toMatchObject({
                label: 'Families invited',
                isHandled: true,
            });
            expect(sentOn('2026-12-01T15:00:00Z').label).toBe('Few sign-ups');
        });
    });

    it('flags a draft that starts soon', () => {
        const draft = {
            live: false,
            enrolledCount: 0,
            firstDay: '2027-03-15',
        };
        expect(labels(draft)).toEqual(['Still a draft']);
        expect(labels({ ...draft, firstDay: '2027-06-15' })).toEqual([]);
        expect(labels({ ...draft, firstDay: '2026-03-15' })).toEqual([]);
        expect(labels({ ...draft, forInformationOnly: true })).toEqual([]);
    });

    it('flags a class it cannot put on a day', () => {
        expect(labels({ weekday: 'First Tuesdays' })).toEqual([
            'Days are unclear',
        ]);
        expect(
            labels({ weekday: 'First Tuesdays', lastDay: '2027-02-02' })
        ).toEqual([]);
    });
});

describe('a class dated from the start of the semester', () => {
    // Entered as Monday, January 4, like every class that semester.
    const wednesday = makeClass({
        id: 'wed',
        name: 'Creek Keepers',
        weekday: 'W',
        firstDay: '2027-01-04',
        signUpsClose: '',
        enrolledCount: 2,
    });

    it('starts on the day it first meets', () => {
        const [fill] = fillsOf([wednesday], '2027-01-04');
        expect(fill.detail).toBe('Wednesdays · starts Jan 6');
        expect(fill.note?.text).toBe('Needs 3 more');
        expect(fillsOf([wednesday], '2027-01-06')[0].detail).toBe(
            'Wednesdays · started Jan 6'
        );
        expect(classConcerns([wednesday], '2027-01-05')[0].text).toBe(
            'Creek Keepers has 2 of at least 5, and starts Jan 6.'
        );
        const draft = { ...wednesday, live: false, enrolledCount: 0 };
        expect(classConcerns([draft], '2027-01-05')[0].text).toContain(
            'starts Jan 6'
        );
    });

    it('counts and sorts from that day too', () => {
        // Three weeks before Wednesday, not before Monday.
        expect(classConcerns([wednesday], '2026-12-15')).toEqual([]);
        expect(classConcerns([wednesday], '2026-12-16')).toHaveLength(1);
        const tuesday = { ...wednesday, id: 'tue', weekday: 'Tu', name: 'Z' };
        expect(nextToStart([wednesday, tuesday], '2027-01-01')?.id).toBe('tue');
        expect(
            fillsOf([wednesday, tuesday], '2027-01-01').map(({ id }) => id)
        ).toEqual(['tue', 'wed']);
    });
});

it('lists the newest enrollments, a family to a line', () => {
    const enrollment = (
        id: string,
        studentName: string,
        seconds: number,
        change: Partial<SemesterEnrollment> = {}
    ) =>
        ({
            id,
            studentName,
            classNames: ['Creek Keepers'],
            timestamp: { _seconds: seconds },
            status: 'enrolled',
            ...change,
        }) as SemesterEnrollment;

    const days: Record<number, string> = {
        3000: '2027-02-09',
        2000: '2027-02-08',
        1000: '2027-02-01',
    };
    expect(
        newestEnrollments(
            [
                enrollment('a', 'Lark Birch', 1),
                enrollment('b', 'Fern Hollow', 2, {
                    checkoutId: 'co',
                    check: { dueOn: '2027-02-20' },
                }),
                enrollment('c', 'Moss Hollow', 2, {
                    checkoutId: 'co',
                    classNames: ['Fire & Cooking'],
                }),
                enrollment('d', 'Gone Away', 3, { status: 'revoked' }),
                enrollment('e', 'Ash Cedar', 3),
            ],
            TODAY,
            (ms) => days[ms]
        )
    ).toEqual([
        {
            id: 'e',
            children: 'Ash Cedar',
            classes: 'Creek Keepers',
            isCheckDue: false,
            when: 'Today',
        },
        {
            id: 'co',
            children: 'Fern Hollow and Moss Hollow',
            classes: 'Creek Keepers and Fire & Cooking',
            isCheckDue: true,
            when: 'Yesterday',
        },
        {
            id: 'a',
            children: 'Lark Birch',
            classes: 'Creek Keepers',
            isCheckDue: false,
            when: 'Feb 1',
        },
    ]);
});

it('sums up the day', () => {
    expect(describeToday(2, 1)).toBe(
        '2 classes today · 1 thing needs attention'
    );
    expect(describeToday(0, 0)).toBe('No classes today');
});
