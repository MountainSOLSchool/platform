import type { MyEnrollmentsResponse } from '@sol/ts/firebase/api-types';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreTimestamp,
    setFirestoreDoc,
} from '../utils';
import type { TestUser } from '../utils';

const day = (text: string) =>
    new FirestoreTimestamp(new Date(`${text}T17:00:00Z`));

describe('getMyEnrollments', () => {
    let parent: TestUser;

    const mine = async (user = parent) =>
        (
            await callFunction<unknown, MyEnrollmentsResponse>({
                functionName: 'getMyEnrollments',
                idToken: user.idToken,
            })
        ).data!;
    const seedClass = (
        id: string,
        name: string,
        start: string,
        semesterId = 'spring'
    ) =>
        setFirestoreDoc(`semesters/${semesterId}/classes`, id, {
            name,
            weekday: 'Tu',
            daily_times: '4:00 to 5:30',
            location: 'Main campus',
            live: true,
            cost: 100,
            class_type: 'Workshop',
            instructors: [],
            students: ['someone-elses-child'],
            start: day(start),
            end: day(start),
            registration_end_date: day(start),
        });
    const seedEnrollment = (
        id: string,
        child: string,
        classIds: Array<string>,
        more: Record<string, unknown> = {}
    ) =>
        setFirestoreDoc('enrollment', id, {
            userId: parent.uid,
            studentId: child.toLowerCase(),
            studentName: `${child} Alder`,
            contactEmail: 'robin@test.com',
            status: 'enrolled',
            classes: classIds.map((classId) => ({
                id: classId,
                semesterId: 'spring',
            })),
            additionalOptionIdsByClassId: {},
            discounts: [],
            finalCost: 100,
            transactionId: `paid-${id}`,
            timestamp: day('2026-12-01'),
            ...more,
        });

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        parent = await createTestUser('robin@test.com', 'password123');
        await setFirestoreDoc('config', 'activeSemester', { id: 'spring' });
        await setFirestoreDoc('config', 'otherSemestersAvailableToEnroll', {
            list: [],
        });
        await setFirestoreDoc('semesters', 'spring', {
            displayName: 'Spring 2027',
        });
        await seedClass('creek', 'Creek Walk', '2027-03-02');
        await seedClass('fire', 'Fire Skills', '2027-01-05');
        await setFirestoreDoc(
            'semesters/spring/classes/creek/additional_options',
            'early',
            { description: 'Early dropoff', cost: 10, students: [] }
        );
    });

    it('shows one payment for brothers and sisters, and what each is in', async () => {
        const together = { checkoutId: 'c', transactionId: 't' };
        await seedEnrollment('a', 'Fern', ['creek', 'fire'], {
            ...together,
            finalCost: 180.1,
            discounts: [{ description: 'FAMILY', amount: 20 }],
        });
        await seedEnrollment('b', 'Wren', ['creek'], {
            ...together,
            finalCost: 90.2,
            discounts: [{ description: 'FAMILY', amount: 10 }],
        });
        const { children, payments, canEnroll } = await mine();
        expect(canEnroll).toBe(true);
        expect(
            children.map(({ name, classes }) => [
                name,
                classes.map(({ title }) => title),
            ])
        ).toEqual([
            ['Fern Alder', ['Fire Skills', 'Creek Walk']],
            ['Wren Alder', ['Creek Walk']],
        ]);
        expect(children[1].classes[0]).toMatchObject({
            weekday: 'Tu',
            dailyTimes: '4:00 to 5:30',
            location: 'Main campus',
            openEnrollmentId: 'b',
            extras: [],
            hasMoreExtras: true,
        });
        expect(payments).toEqual([
            expect.objectContaining({
                total: 270.3,
                saved: 30,
                refunded: 0,
                transactionId: 't',
            }),
        ]);
        expect(payments[0].children).toHaveLength(2);
    });

    it('keeps a cancelled enrollment as a payment, not as a class', async () => {
        await seedEnrollment('a', 'Fern', ['creek'], {
            status: 'revoked',
            refundedAmount: 100,
        });
        const { children, payments } = await mine();
        expect(children).toEqual([]);
        expect(payments).toEqual([
            expect.objectContaining({ total: 100, refunded: 100 }),
        ]);
        expect(payments[0].children[0]).toMatchObject({
            isCancelled: true,
            classTitles: ['Creek Walk'],
        });
    });

    it('shows what was first paid after part of it is refunded', async () => {
        await seedEnrollment('a', 'Fern', ['creek'], {
            finalCost: 100,
            paidAmount: 180,
            refundedAmount: 80,
        });
        expect((await mine()).payments[0]).toMatchObject({
            total: 180,
            refunded: 80,
        });
    });

    it('never calls a check paid before it is received', async () => {
        const byCheck = (received?: object) => ({
            checkoutId: 'c',
            transactionId: '',
            check: {
                dueOn: '2026-12-15',
                ...(received && { received }),
            },
        });
        const received = {
            on: '2026-12-10',
            by: 'staff@test.com',
            at: '2026-12-10T15:00:00.000Z',
        };
        await seedEnrollment('a', 'Fern', ['creek'], byCheck());
        // Cancelled before the check came, so nobody pays for this one.
        await seedEnrollment('b', 'Wren', ['creek'], {
            ...byCheck(),
            status: 'revoked',
            refundedAmount: 0,
        });
        const [owed] = (await mine()).payments;
        expect(owed).toMatchObject({ total: 100, refunded: 0 });
        expect(owed.check).toEqual({ dueOn: '2026-12-15' });

        await seedEnrollment('a', 'Fern', ['creek'], byCheck(received));
        const { payments } = await mine();
        expect(payments[0]).toMatchObject({ total: 100, refunded: 0 });
        expect(payments[0].check).toEqual({
            dueOn: '2026-12-15',
            receivedOn: '2026-12-10',
        });
        expect(JSON.stringify(payments)).not.toContain('staff@test.com');
    });

    it('shows extras added later with the class they belong to', async () => {
        await seedEnrollment('a', 'Fern', ['creek']);
        await seedEnrollment('later', 'Fern', ['creek'], {
            enrollmentType: 'addendum',
            originalEnrollmentId: 'a',
            additionalOptionIdsByClassId: { creek: ['early'] },
            timestamp: day('2026-12-05'),
            finalCost: 10,
        });
        const { children, payments } = await mine();
        expect(children[0].classes).toEqual([
            expect.objectContaining({
                extras: ['Early dropoff'],
                hasMoreExtras: false,
                openEnrollmentId: 'a',
            }),
        ]);
        expect(payments.map(({ id }) => id)).toEqual(['later', 'a']);
    });

    it('copes with deleted classes, old records and unpaid attempts', async () => {
        await seedEnrollment('a', 'Fern', ['creek', 'deleted']);
        await setFirestoreDoc('enrollment', 'old', {
            userId: parent.uid,
            studentId: 'fern',
            studentName: 'Fern Alder',
            status: 'enrolled',
            classIds: ['long-ago'],
            finalCost: 50,
            timestamp: day('2022-03-01'),
        });
        await seedEnrollment('unpaid', 'Fern', ['fire'], { status: 'failed' });
        const { children, payments } = await mine();
        expect(children[0].classes.map(({ title }) => title)).toEqual([
            'Creek Walk',
        ]);
        expect(payments.map(({ id }) => id)).toEqual(['a', 'old']);
    });

    it("never shows another family's, or who else is in a class", async () => {
        await seedEnrollment('a', 'Fern', ['creek']);
        expect(JSON.stringify(await mine())).not.toContain(
            'someone-elses-child'
        );
        const stranger = await createTestUser('s@test.com', 'password123');
        expect(await mine(stranger)).toEqual({
            children: [],
            payments: [],
            canEnroll: true,
        });
    });
});
