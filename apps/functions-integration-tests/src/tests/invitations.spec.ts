import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreRef,
    FirestoreTimestamp,
    setFirestoreDoc,
} from '../utils';
import type { TestUser } from '../utils';
import { ADMIN_USER, NON_ADMIN_USER } from '../fixtures';
import type {
    GetInvitationResponse,
    GetSentInvitationsResponse,
} from '@sol/ts/firebase/api-types';

const SEMESTER_ID = 'test-semester-invitations';

describe('invitations (the staff Invite Families page)', () => {
    let admin: TestUser;
    let parent: TestUser;

    const call = <T>(name: string, data: unknown = {}, user = admin) =>
        callFunction<unknown, T>({
            functionName: `invitations/${name}`,
            data,
            idToken: user.idToken,
        });
    const invitation = async () =>
        (
            await call<GetInvitationResponse>('getInvitation', {
                semesterId: SEMESTER_ID,
                classIds: ['trees'],
            })
        ).data!;

    beforeAll(async () => {
        await clearAuthEmulator();
        admin = await createTestUser(ADMIN_USER.email, ADMIN_USER.password);
        parent = await createTestUser(
            NON_ADMIN_USER.email,
            NON_ADMIN_USER.password
        );
    });

    beforeEach(async () => {
        await clearFirestoreEmulator();
        await setFirestoreDoc('admins', admin.uid, {
            userId: admin.uid,
            email: admin.email,
        });
        const lastMonth = new Date();
        lastMonth.setMonth(lastMonth.getMonth() - 1);
        for (const [id, email, otherParent] of [
            ['enrolled', 'enrolled@test.com', 'other@test.com'],
            // The same family, under the other parent's address.
            ['sibling', 'Other@test.com', 'other@test.com'],
            ['invited', 'invited@test.com', 'second@test.com'],
        ]) {
            await setFirestoreDoc('students', id, {
                first_name: id,
                last_name: 'Test',
                primary_first_name: 'Pat',
                primary_last_name: id,
                primary_email: email,
                guardians: [
                    { first_name: 'Sam', last_name: id, email: otherParent },
                ],
            });
            await setFirestoreDoc('enrollment', `enr-${id}`, {
                status: 'enrolled',
                studentId: id,
                studentName: id,
                contactEmail: email,
                timestamp: new FirestoreTimestamp(lastMonth),
            });
        }
        await setFirestoreDoc(`semesters/${SEMESTER_ID}/classes`, 'trees', {
            name: 'Trees',
            grade_range_start: 0,
            grade_range_end: 0,
            students: [new FirestoreRef('students/enrolled')],
        });
    });

    afterAll(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
    });

    const emails = (families: Array<{ email: string }>) =>
        families.map(({ email }) => email);
    const listed = async (isLeftOut: boolean) =>
        emails(
            (await invitation()).families.filter(
                (family) => family.isLeftOut === isLeftOut
            )
        );

    it('invites past families with nobody in the semester', async () => {
        expect(await listed(false)).toEqual(['invited@test.com']);
        expect(await listed(true)).toEqual([]);
    });

    it('leaves out a family that asked, until staff undo it', async () => {
        const leaveOut = (isLeftOut: boolean) =>
            call('leaveOut', { email: 'Invited@test.com', isLeftOut });
        await leaveOut(true);
        expect(await listed(false)).toEqual([]);
        expect(await listed(true)).toEqual(['invited@test.com']);
        await leaveOut(false);
        expect(await listed(false)).toHaveLength(1);
    });

    describe('why a family is on the list', () => {
        // Third grade in winter 2027.
        const THIRD_GRADER = '2018-03-09';
        const enroll = async (
            id: string,
            student: Record<string, unknown>,
            semesterIds: Array<string> = ['fall2026']
        ) => {
            const email = `${id}@test.com`;
            await setFirestoreDoc('students', id, {
                first_name: id,
                primary_email: email,
                ...student,
            });
            await setFirestoreDoc('enrollment', `enr-${id}`, {
                status: 'enrolled',
                studentId: id,
                contactEmail: email,
                classes: semesterIds.map((semesterId) => ({
                    id: 'any',
                    semesterId,
                })),
                timestamp: new FirestoreTimestamp(new Date()),
            });
        };
        const whyFor = async (id: string) => {
            const { data } = await call<GetInvitationResponse>(
                'getInvitation',
                { semesterId: SEMESTER_ID, classIds: ['knives', 'big'] }
            );
            return data!.families.find(
                ({ email }) => email === `${id}@test.com`
            )!;
        };

        beforeEach(async () => {
            const start = new FirestoreTimestamp(
                new Date('2027-01-04T17:00:00Z')
            );
            const classes = `semesters/${SEMESTER_ID}/classes`;
            await setFirestoreDoc(classes, 'knives', {
                start,
                grade_range_start: 2,
                grade_range_end: 5,
                units: [new FirestoreRef('units/knife')],
            });
            await setFirestoreDoc(classes, 'big', {
                start,
                grade_range_start: 6,
                grade_range_end: 12,
            });
            const ids = ['knife', 'fire', 'knots', 'maps', 'food'];
            for (const id of ids) {
                await setFirestoreDoc('units', id, { name: id });
            }
            await setFirestoreDoc('paths', 'ranger', {
                name: 'Ranger',
                requirements: ids.map((id) => new FirestoreRef(`units/${id}`)),
            });
        });

        it('is the latest semester they were in', async () => {
            await enroll('ash', { birth_date: THIRD_GRADER }, [
                'summer2026',
                'fall2026',
                'spring2026',
            ]);
            expect(await whyFor('ash')).toMatchObject({
                reason: 'semester',
                semesterId: 'fall2026',
                fits: ['knives'],
                neededClassIds: [],
            });
        });

        it('is a unit they need when they are close to finishing', async () => {
            const learned = (...ids: Array<string>) => ({
                birth_date: THIRD_GRADER,
                completed_units: ids.map(
                    (id) => new FirestoreRef(`units/${id}`)
                ),
            });
            await enroll('close', learned('fire', 'knots', 'maps'));
            await enroll('early', learned('fire'));
            await enroll('has', learned('knife', 'knots', 'maps'));
            expect(await whyFor('close')).toMatchObject({
                reason: 'closeToFinishing',
                neededClassIds: ['knives'],
            });
            expect((await whyFor('early')).reason).toBe('semester');
            expect((await whyFor('has')).reason).toBe('semester');
        });

        it('says when no child is in the right grade', async () => {
            await enroll('small', { birth_date: '2020-10-01' });
            expect(await whyFor('small')).toMatchObject({
                reason: 'noFit',
                fits: [],
            });
        });

        it('counts a brother or sister who fits', async () => {
            await enroll('small', { birth_date: '2020-10-01' });
            await setFirestoreDoc('students', 'older', {
                primary_email: 'Small@test.com',
                birth_date: '9/24/2013',
            });
            expect(await whyFor('small')).toMatchObject({
                reason: 'semester',
                fits: ['big'],
            });
        });

        it("says when a grade isn't known", async () => {
            await enroll('mystery', {});
            expect((await whyFor('mystery')).reason).toBe('gradeUnknown');
        });

        it('sends no birth dates or grades', async () => {
            await enroll('ash', { birth_date: THIRD_GRADER });
            expect(Object.keys(await whyFor('ash')).sort()).toEqual([
                'email',
                'fits',
                'isLeftOut',
                'name',
                'neededClassIds',
                'reason',
                'semesterId',
                'students',
            ]);
        });
    });

    it('remembers when it was sent, until staff undo it', async () => {
        const mark = (isSent: boolean) =>
            call('markSent', { semesterId: SEMESTER_ID, families: 1, isSent });
        const sent = async () =>
            (await call<GetSentInvitationsResponse>('getSent')).data!.sent;
        await mark(true);
        expect(await sent()).toMatchObject([
            { semesterId: SEMESTER_ID, families: 1 },
        ]);
        await mark(false);
        expect(await sent()).toEqual([]);
    });

    it("invites one semester's families to the next", async () => {
        await setFirestoreDoc('semesters/last-summer/classes', 'camp', {
            name: 'Camp',
            students: [
                new FirestoreRef('students/enrolled'),
                new FirestoreRef('students/invited'),
            ],
        });
        const both = { semesterId: SEMESTER_ID, fromSemesterId: 'last-summer' };
        const { data } = await call<GetInvitationResponse>('getInvitation', {
            ...both,
            classIds: ['trees'],
        });
        expect(data!.families).toMatchObject([
            {
                email: 'invited@test.com',
                reason: 'semester',
                semesterId: 'last-summer',
            },
        ]);

        // Each has its own record, so one doesn't stand in for the other.
        for (const invited of [both, { semesterId: SEMESTER_ID }]) {
            await call('markSent', { ...invited, families: 1, isSent: true });
        }
        const sent = async () =>
            (await call<GetSentInvitationsResponse>('getSent')).data!.sent;
        expect(await sent()).toHaveLength(2);
        await call('markSent', { ...both, families: 1, isSent: false });
        expect(await sent()).toMatchObject([{ semesterId: SEMESTER_ID }]);
        expect((await sent())[0]).not.toHaveProperty('fromSemesterId');
    });

    // The Firebase client sends undefined as null, as the page does without ?from=.
    it('takes a null semester to invite from as none', async () => {
        const invited = { semesterId: SEMESTER_ID, fromSemesterId: null };
        const { status, data } = await call<GetInvitationResponse>(
            'getInvitation',
            { ...invited, classIds: ['trees'] }
        );
        expect(status).toBe(200);
        expect(data).toEqual(await invitation());
        expect(emails(data!.families)).toEqual(['invited@test.com']);

        const mark = async (isSent: boolean) =>
            (await call('markSent', { ...invited, families: 1, isSent }))
                .status;
        const sent = async () =>
            (await call<GetSentInvitationsResponse>('getSent')).data!.sent;
        expect(await mark(true)).toBe(200);
        expect(await sent()).toMatchObject([{ semesterId: SEMESTER_ID }]);
        expect((await sent())[0]).not.toHaveProperty('fromSemesterId');
        // The same record as when it's left out, so either one can undo it.
        await call('markSent', {
            semesterId: SEMESTER_ID,
            families: 1,
            isSent: false,
        });
        expect(await sent()).toEqual([]);
        await mark(true);
        expect(await mark(false)).toBe(200);
        expect(await sent()).toEqual([]);
    });

    it('remembers who does a task and whether it is done', async () => {
        const task = { taskId: 'open-summer-2027', who: ' Robin ' };
        await call('saveProgress', { ...task, isDone: false });
        await call('saveProgress', { ...task, isDone: true });
        const { data } = await call<GetSentInvitationsResponse>('getSent');
        expect(data!.progress).toEqual([
            { taskId: 'open-summer-2027', who: 'Robin', isDone: true },
        ]);
    });

    it('refuses what it cannot use', async () => {
        for (const [name, data] of [
            ['getInvitation', { semesterId: 'a/b', classIds: ['c'] }],
            ['getInvitation', { semesterId: 'a' }],
            ['getInvitation', { semesterId: 'a', classIds: [] }],
            ['getInvitation', { semesterId: 'a', classIds: ['b/c'] }],
            [
                'getInvitation',
                { semesterId: 'a', fromSemesterId: 'b/c', classIds: ['c'] },
            ],
            ['saveProgress', { taskId: 'a/b', who: '', isDone: true }],
            [
                'markSent',
                { semesterId: SEMESTER_ID, families: -1, isSent: true },
            ],
            ['leaveOut', { email: 'nobody', isLeftOut: true }],
        ] as const) {
            expect((await call(name, data)).status).toBe(400);
        }
    });

    it.each([
        'getInvitation',
        'getSent',
        'markSent',
        'leaveOut',
        'saveProgress',
    ])('is only for staff: %s', async (name) => {
        const { status } = await call(
            name,
            { semesterId: SEMESTER_ID },
            parent
        );
        expect(status).toBe(403);
    });
});
