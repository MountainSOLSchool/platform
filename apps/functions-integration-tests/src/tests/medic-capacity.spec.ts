import type { MedicEnrollResponse } from '@sol/ts/firebase/api-types';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    getFirestoreDoc,
    listFirestoreDocs,
    setFirestoreDoc,
} from '../utils';

const CLASS_ID = 'medic-capacity-class';
const MAX_STUDENTS = 5;

const seedClass = (enrolledCount: number) =>
    setFirestoreDoc('medic_classes', CLASS_ID, {
        name: 'Wilderness First Aid',
        status: 'published',
        cost: 100,
        enrolledCount,
        maxStudents: MAX_STUDENTS,
    });

const enroll = (
    studentEmail: string,
    { nonce = 'fake-valid-nonce', expectedCost = 100 } = {}
) =>
    callFunction<unknown, MedicEnrollResponse>({
        functionName: 'enrollMedic',
        data: {
            classId: CLASS_ID,
            studentName: 'Test Medic',
            studentEmail,
            paymentMethodNonce: nonce,
            deviceData: '{}',
            paymentMethodType: 'CreditCard',
            expectedCost,
        },
    });

const enrolledCount = async () =>
    (await getFirestoreDoc('medic_classes', CLASS_ID))?.['enrolledCount'];

describe('Medic class capacity', () => {
    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
    });

    afterAll(async () => {
        await clearFirestoreEmulator();
    });

    it('charges only one of several people taking the last spot at once', async () => {
        await seedClass(MAX_STUDENTS - 1);

        const responses = await Promise.all(
            [1, 2, 3, 4].map((n) => enroll(`last-spot-${n}@test.com`))
        );

        const full = responses.filter(({ data }) => data?.classFull);
        expect(full).toHaveLength(3);
        expect(full[0].data).toEqual({
            success: false,
            classFull: true,
            error: "This class is now full. You haven't been charged.",
        });
        expect(await listFirestoreDocs('payments')).toHaveLength(1);
        expect(await listFirestoreDocs('medic_enrollments')).toHaveLength(1);
        expect(await enrolledCount()).toBe(MAX_STUDENTS);
    });

    it('gives the spot back when the payment is refused', async () => {
        await seedClass(MAX_STUDENTS - 1);

        const refused = await enroll('refused@test.com', {
            nonce: 'fake-processor-declined-visa-nonce',
        });
        expect(refused.status).toBe(400);
        expect(await enrolledCount()).toBe(MAX_STUDENTS - 1);

        const next = await enroll('next@test.com');
        expect(next.status).toBe(200);
        expect(await enrolledCount()).toBe(MAX_STUDENTS);
    });

    it("doesn't take a spot when the price changed", async () => {
        await seedClass(0);

        await enroll('price@test.com', { expectedCost: 90 });

        expect(await enrolledCount()).toBe(0);
        expect(await listFirestoreDocs('payments')).toHaveLength(0);
    });
});
