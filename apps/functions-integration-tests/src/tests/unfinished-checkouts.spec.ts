import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    EMULATOR_CONFIG,
    FAMILY,
    FirestoreTimestamp,
    listFirestoreDocs,
    runScheduled,
    seedFamily,
    setFirestoreDoc,
    studentForm,
} from '../utils';

/**
 * The emulator's Braintree never has a sale to find, so telling a paid checkout
 * from an unpaid one is covered by `check-unfinished-checkouts.spec.ts`.
 */

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

const seedEnrollment = (
    id: string,
    record: Record<string, unknown>,
    minutes = 30
) =>
    setFirestoreDoc('enrollment', id, {
        userId: 'parent',
        studentName: 'Fern Test',
        contactEmail: 'parent@test.com',
        finalCost: 120,
        classes: [],
        timestamp: new FirestoreTimestamp(minutesAgo(minutes)),
        ...record,
    });

const seedNewCheckout = async (
    id: string,
    { minutes = 30, ...checkout }: { minutes?: number; answer?: object } = {}
) => {
    const startedAt = minutesAgo(minutes).toISOString();
    await setFirestoreDoc(`families/${id}/progress`, 'current', {
        paying: { checkoutId: id, startedAt },
    });
    await setFirestoreDoc(`families/${id}/checkouts`, id, {
        startedAt,
        total: 987,
        email: 'parent@test.com',
        children: [],
        ...checkout,
    });
};

const alerts = async () => {
    runScheduled('checkUnfinishedCheckouts');
    return (await listFirestoreDocs('mail'))
        .filter(({ id }) => id.startsWith('checkout-alert-'))
        .map(({ id }) => id.replace('checkout-alert-', ''))
        .sort();
};

describe('Unfinished checkouts', () => {
    beforeEach(clearFirestoreEmulator);
    afterAll(clearFirestoreEmulator);

    it('emails staff once about each one', async () => {
        await seedEnrollment('stopped', { status: 'pending' });
        await seedEnrollment('no-class', {
            status: 'enrolled',
            areClassesSaved: false,
        });
        await seedNewCheckout('new');

        const expected = ['classes-no-class', 'unpaid-new', 'unpaid-stopped'];
        expect(await alerts()).toEqual(expected);
        expect(await alerts()).toEqual(expected);

        const [mail] = (await listFirestoreDocs('mail')).filter(
            ({ id }) => id === 'checkout-alert-unpaid-new'
        );
        expect(mail.data).toMatchObject({
            to: expect.stringContaining('info@mountainsol.org'),
            message: {
                subject: 'An enrollment stopped before it was finished',
                text: expect.stringContaining(
                    `${EMULATOR_CONFIG.origin}/admin/enrollments`
                ),
            },
        });
        const { text } = mail.data['message'] as { text: string };
        expect(text).toContain('parent@test.com');
        expect(text).not.toMatch(/Fern|987/);
    });

    it('leaves finished and recent ones alone', async () => {
        await seedEnrollment('done', { status: 'pending' });
        await seedEnrollment('done-result', {
            status: 'enrolled',
            relatedId: 'done',
            areClassesSaved: true,
        });
        await seedEnrollment('declined', { status: 'pending' });
        await seedEnrollment('declined-result', {
            status: 'failed',
            relatedId: 'declined',
        });
        await seedEnrollment('from-before', { status: 'enrolled' });
        await seedEnrollment('revoked', {
            status: 'revoked',
            areClassesSaved: false,
        });
        await seedEnrollment('paying-now', { status: 'pending' }, 5);
        await seedNewCheckout('new-paying-now', { minutes: 5 });
        await seedNewCheckout('new-answered', {
            answer: { refused: { reason: 'declined' } },
        });

        expect(await alerts()).toEqual([]);
    });

    it('marks a normal enrollment as finished', async () => {
        await clearAuthEmulator();
        const parent = await createTestUser(
            'parent@test.com',
            'testpassword123'
        );
        await seedFamily(parent);
        const nextYear = new FirestoreTimestamp(minutesAgo(-365 * 24 * 60));
        await setFirestoreDoc(
            `semesters/${FAMILY.semesterId}/classes`,
            'creek',
            {
                name: 'Creek',
                live: true,
                cost: 100,
                class_type: 'Standard',
                max_student_size: 12,
                instructors: [],
                students: [],
                start: nextYear,
                end: nextYear,
                registration_end_date: nextYear,
            }
        );
        const { status } = await callFunction({
            functionName: 'enroll',
            idToken: parent.idToken,
            data: {
                selectedClasses: [
                    { id: 'creek', semesterId: FAMILY.semesterId },
                ],
                student: studentForm(),
                releaseSignatures: [],
                discountCodes: [],
                userCostsToSelectedClassIds: {},
                additionalOptionIdsByClassId: {},
                paymentMethod: { nonce: 'fake-valid-nonce', deviceData: '{}' },
            },
        });
        expect(status).toBe(200);

        const enrolled = (await listFirestoreDocs('enrollment')).filter(
            ({ data }) => data['relatedId']
        );
        expect(enrolled.map(({ data }) => data)).toEqual([
            expect.objectContaining({
                status: 'enrolled',
                areClassesSaved: true,
            }),
        ]);
    });
});
