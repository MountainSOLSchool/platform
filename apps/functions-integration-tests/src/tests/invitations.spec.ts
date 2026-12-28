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
            students: [new FirestoreRef('students/enrolled')],
        });
    });

    afterAll(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
    });

    const emails = (contacts: Array<{ email: string }>) =>
        contacts.map(({ email }) => email);

    it('invites past families with nobody in the semester', async () => {
        const { contacts, leftOut } = await invitation();
        expect(emails(contacts)).toEqual(['invited@test.com']);
        expect(leftOut).toEqual([]);
    });

    it('leaves out a family that asked, until staff undo it', async () => {
        const leaveOut = (isLeftOut: boolean) =>
            call('leaveOut', { email: 'Invited@test.com', isLeftOut });
        await leaveOut(true);
        const { contacts, leftOut } = await invitation();
        expect(contacts).toEqual([]);
        expect(emails(leftOut)).toEqual(['invited@test.com']);
        await leaveOut(false);
        expect(emails((await invitation()).contacts)).toHaveLength(1);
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

    it('refuses what it cannot use', async () => {
        for (const [name, data] of [
            ['getInvitation', { semesterId: 'a/b' }],
            [
                'markSent',
                { semesterId: SEMESTER_ID, families: -1, isSent: true },
            ],
            ['leaveOut', { email: 'nobody', isLeftOut: true }],
        ] as const) {
            expect((await call(name, data)).status).toBe(400);
        }
    });

    it.each(['getInvitation', 'getSent', 'markSent', 'leaveOut'])(
        'is only for staff: %s',
        async (name) => {
            const { status } = await call(
                name,
                { semesterId: SEMESTER_ID },
                parent
            );
            expect(status).toBe(403);
        }
    );
});
