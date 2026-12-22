import type {
    CheckoutResponse,
    GetFamilyResponse,
    SaveFamilyProgressRequest,
} from '@sol/ts/firebase/api-types';
import {
    callFunction,
    childNamed,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreTimestamp,
    getFirestoreDoc,
    listFirestoreDocs,
    setFirestoreDoc,
    setUpReadyFamily,
} from '../utils';
import type { TestUser } from '../utils';

const SEMESTER = 'review-semester';
const FAMILY_SECTIONS = [
    'contact',
    'address',
    'guardians',
    'pickup',
    'emergencyContacts',
    'doctor',
    'insurance',
];
const CHILD_SECTIONS = ['basics', 'about', 'livesWith', 'health', 'outdoors'];
const PERMISSIONS = [
    { id: 'medical', version: 1 },
    { id: 'liability', version: 1 },
];
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

describe('Two-year review', () => {
    let parent: TestUser;
    let fern: string;

    const call = <T>(functionName: string, data?: object) =>
        callFunction<object, T>({
            functionName,
            idToken: parent.idToken,
            data,
        });
    const family = async () =>
        (await call<GetFamilyResponse>('getFamily')).data!;
    const confirm = (
        confirmed: NonNullable<SaveFamilyProgressRequest['confirmed']>
    ) => call('saveFamilyProgress', { confirmed });
    const checkOut = async () => {
        await call('signPermissions', {
            name: 'Robin Alder',
            childIds: [fern],
            permissions: PERMISSIONS,
        });
        const { data } = await call<CheckoutResponse>('checkout', {
            checkoutId: `review-${crypto.randomUUID()}`,
            children: [
                {
                    childId: fern,
                    classes: [
                        { id: 'pond', semesterId: SEMESTER, optionIds: [] },
                    ],
                },
            ],
            discountCodes: [],
            expectedTotal: 0,
        });
        return data;
    };
    const student = async () =>
        (await getFirestoreDoc('students', fern)) as Record<string, unknown>;
    /** Changes one field, since the emulator helper replaces documents. */
    const setReviewedAt = async (date: Date | undefined) => {
        const { last_reviewed_student_info_timestamp: _, ...rest } =
            await student();
        await setFirestoreDoc('students', fern, {
            ...rest,
            ...(date && {
                last_reviewed_student_info_timestamp: date.toISOString(),
            }),
        });
    };

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        await setFirestoreDoc('config', 'newEnrollment', { isOpen: true });
        const inDays = (days: number) => new FirestoreTimestamp(daysAgo(-days));
        for (const id of ['creek', 'pond']) {
            await setFirestoreDoc(`semesters/${SEMESTER}/classes`, id, {
                name: id,
                live: true,
                cost: 0,
                students: [],
                instructors: [],
                start: inDays(10),
                end: inDays(40),
                registration_end_date: inDays(9),
            });
        }
        parent = await createTestUser('parent@test.com', 'password123');
        // Enrolled before, through the new enrollment.
        [fern] = await setUpReadyFamily(parent, ['Fern']);
        await call('checkout', {
            checkoutId: 'review-first-time',
            children: [
                {
                    childId: fern,
                    classes: [
                        { id: 'creek', semesterId: SEMESTER, optionIds: [] },
                    ],
                },
            ],
            discountCodes: [],
            expectedTotal: 0,
        });
        expect((await family()).children[0]).toMatchObject({
            id: fern,
            isNew: false,
            isReviewDue: false,
        });
    });

    it('is due after two years, and enrolling waits until everything is confirmed', async () => {
        await setReviewedAt(daysAgo(3 * 365));
        expect((await family()).children[0].isReviewDue).toBe(true);
        const refused = { refused: { reason: 'detailsMissing' } };
        expect(await checkOut()).toEqual(refused);

        await confirm({ sections: FAMILY_SECTIONS });
        await confirm({
            childId: fern,
            sections: CHILD_SECTIONS.filter((section) => section !== 'health'),
        });
        expect(await checkOut()).toEqual(refused);

        await confirm({ childId: fern, sections: ['health'] });
        expect(await checkOut()).toHaveProperty('enrolled');
        const reviewedAt = String(
            (await student())['last_reviewed_student_info_timestamp']
        );
        expect(Date.parse(reviewedAt)).toBeGreaterThan(daysAgo(1).getTime());
        // The current enrollment reads the same date.
        const { data } = await call<{ isOutOfDate: boolean }>(
            'doesStudentInfoRequireReview',
            { studentId: fern }
        );
        expect(data?.isOutOfDate).toBe(false);
    });

    it('counts a change as reviewing that part', async () => {
        await setReviewedAt(daysAgo(3 * 365));
        const { health } = childNamed('Fern');
        await call('saveChild', { childId: fern, changes: { health } });
        expect((await family()).progress.reviewed[fern]).toEqual(['health']);
    });

    it("doesn't count guardians who only changed along with the parent", async () => {
        const { family: saved } = await family();
        await call('saveFamily', {
            changes: { contact: saved.contact, guardians: saved.guardians },
            shown: ['contact'],
        });
        expect((await family()).progress.reviewed['family']).toEqual([
            'contact',
        ]);
    });

    it('agrees with the current enrollment about who is due', async () => {
        const [enrollment] = await listFirestoreDocs('enrollment');
        const isDue = async (
            reviewedAt: Date | undefined,
            enrolledAt: Date
        ) => {
            await setReviewedAt(reviewedAt);
            await setFirestoreDoc('enrollment', enrollment.id, {
                userId: parent.uid,
                studentId: fern,
                status: 'enrolled',
                classes: [],
                timestamp: new FirestoreTimestamp(enrolledAt),
            });
            const { data } = await call<{ isOutOfDate: boolean }>(
                'doesStudentInfoRequireReview',
                { studentId: fern }
            );
            const here = (await family()).children[0].isReviewDue;
            expect(here).toBe(data?.isOutOfDate);
            return here;
        };
        expect(await isDue(undefined, daysAgo(900))).toBe(true);
        expect(await isDue(undefined, daysAgo(100))).toBe(false);
        expect(await isDue(daysAgo(900), daysAgo(100))).toBe(true);
        expect(await isDue(daysAgo(100), daysAgo(900))).toBe(false);
    });

    it.each([
        ["another family's child", { childId: 'theirs', sections: ['health'] }],
        ['a section that is not theirs', { sections: ['health'] }],
        ['something else entirely', { sections: 'health' }],
    ])('refuses to confirm %s', async (_, confirmed) => {
        const { status } = await confirm(confirmed as never);
        expect(status).toBe(400);
    });
});
