import { startOfSchoolDay } from '@sol/classes/domain';
import type {
    CheckoutChild,
    CheckoutRequest,
    CheckoutResponse,
    FinanceTransaction,
    GetFamilyResponse,
    PriceCheckoutResponse,
    RevokeEnrollmentRequest,
} from '@sol/ts/firebase/api-types';
import {
    callFunction,
    childNamed,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreRef,
    FirestoreTimestamp,
    getFirestoreDoc,
    listFirestoreDocs,
    sendEnrollmentEmail,
    setFirestoreDoc,
    setUpReadyFamily,
} from '../utils';
import type { TestUser } from '../utils';
import { ADMIN_USER } from '../fixtures';

const SEMESTER = 'checkout-semester';
const CLASSES = `semesters/${SEMESTER}/classes`;
const CARD = { nonce: 'fake-valid-nonce', deviceData: '{}' };
const DECLINED = {
    nonce: 'fake-processor-declined-visa-nonce',
    deviceData: '{}',
};
const daysFromNow = (days: number) =>
    new FirestoreTimestamp(new Date(Date.now() + days * 86_400_000));

describe('Checkout', () => {
    let parent: TestUser;
    let admin: TestUser;
    let fern: string;
    let wren: string;
    let count = 0;

    const call = <T>(user: TestUser, functionName: string, data?: object) =>
        callFunction<object, T>({ functionName, idToken: user.idToken, data });
    const seedClass = (id: string, overrides: object = {}) =>
        setFirestoreDoc(CLASSES, id, {
            name: id,
            description: '',
            live: true,
            cost: 100,
            class_type: 'Standard',
            max_student_size: 10,
            students: [],
            instructors: [],
            start: daysFromNow(10),
            end: daysFromNow(40),
            registration_end_date: daysFromNow(9),
            ...overrides,
        });
    const taking = (
        childId: string,
        ids: Array<string>,
        extra: Partial<CheckoutChild['classes'][number]> = {}
    ): CheckoutChild => ({
        childId,
        classes: ids.map((id) => ({
            id,
            semesterId: SEMESTER,
            optionIds: [],
            ...extra,
        })),
    });
    const newId = () => `checkout-test-${++count}`;
    const pay = async (
        request: Partial<CheckoutRequest> & Pick<CheckoutRequest, 'children'>,
        user = parent
    ) =>
        (
            await call<CheckoutResponse>(user, 'checkout', {
                checkoutId: newId(),
                discountCodes: [],
                expectedTotal: 200,
                paymentMethod: CARD,
                ...request,
            })
        ).data;
    const bothTakeCreek = () => [
        taking(fern, ['creek']),
        taking(wren, ['creek']),
    ];
    const enrollments = async () =>
        (await listFirestoreDocs('enrollment')).map(({ id, data }) => ({
            id,
            ...data,
        })) as Array<{ id: string; [field: string]: unknown }>;
    const rosterOf = async (id: string) =>
        (
            ((await getFirestoreDoc(CLASSES, id))?.['students'] ??
                []) as Array<string>
        ).map((path) => String(path).split('/').pop());

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        await setFirestoreDoc('config', 'newEnrollment', { isOpen: true });
        await setFirestoreDoc('config', 'activeSemester', { id: SEMESTER });
        parent = await createTestUser('parent@test.com', 'password123');
        admin = await createTestUser(ADMIN_USER.email, ADMIN_USER.password);
        await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
        await setFirestoreDoc('finance_users', admin.uid, {
            userId: admin.uid,
        });
        await seedClass('creek');
        await seedClass('pond', { cost: 80 });
        [fern, wren] = await setUpReadyFamily(parent, ['Fern', 'Wren']);
    });

    it('takes a class through the end of its last day', async () => {
        await seedClass('creek', {
            registration_end_date: new FirestoreTimestamp(
                new Date(startOfSchoolDay(Date.now()))
            ),
        });
        expect(await pay({ children: bothTakeCreek() })).toMatchObject({
            enrolled: { total: 200 },
        });
    });

    it('enrolls every child with one payment, a record each, and a full student record', async () => {
        const answer = await pay({
            children: [taking(fern, ['creek', 'pond']), taking(wren, ['pond'])],
            expectedTotal: 260,
        });
        expect(answer).toEqual({
            enrolled: { total: 260, email: 'parent@test.com' },
        });

        const saved = await enrollments();
        expect(saved).toHaveLength(2);
        const ofFern = saved.find((e) => e['studentId'] === fern);
        const ofWren = saved.find((e) => e['studentId'] === wren);
        expect(ofFern).toMatchObject({
            userId: parent.uid,
            studentName: 'Fern Alder',
            contactEmail: 'robin@test.com',
            finalCost: 180,
            status: 'enrolled',
            transactionId: 'emulator-mock-txn',
            classes: [
                { id: 'creek', semesterId: SEMESTER },
                { id: 'pond', semesterId: SEMESTER },
            ],
        });
        expect(ofWren).toMatchObject({ finalCost: 80 });
        expect(ofWren?.['checkoutId']).toBe(ofFern?.['checkoutId']);
        expect(await rosterOf('creek')).toEqual([fern]);
        expect(await rosterOf('pond')).toEqual([fern, wren]);

        // What rosters, info sheets and health reports read.
        expect(await getFirestoreDoc('students', fern)).toMatchObject({
            first_name: 'Fern',
            birth_date: '2018-03-09T12:00:00.000Z',
            primary_email: 'robin@test.com',
            student_address: '12 Sample St',
            code_word: 'heron',
            emergency_contacts: [
                { first_name: 'May Alder' },
                { first_name: 'Ben Finch' },
            ],
            guardians: [
                { first_name: 'Robin Alder', resides_with_student: true },
            ],
            doctor: 'Dr. Sample',
            does_not_have_insurance: true,
            has_life_threatening_allergies: true,
            allergies: 'Bees',
            authorized_to_administer_meds: 'No',
            ok_deet_bugspray: false,
            ok_to_photograph: false,
        });

        // They're students now, and nothing is left in progress.
        const { data } = await call<GetFamilyResponse>(parent, 'getFamily');
        expect(data!.children.map(({ id, isNew }) => ({ id, isNew }))).toEqual(
            expect.arrayContaining([
                { id: fern, isNew: false },
                { id: wren, isNew: false },
            ])
        );
        expect(data!.progress).toEqual({
            reviewed: {},
            taking: {},
            unfinished: {},
        });
        expect(
            await listFirestoreDocs(`families/${parent.uid}/children`)
        ).toEqual([]);
    });

    it('answers the same checkout the same way, without charging or enrolling again', async () => {
        const request = { checkoutId: newId(), children: bothTakeCreek() };
        const first = await pay(request);
        expect(first).toHaveProperty('enrolled');
        expect(await pay(request)).toEqual(first);
        expect(await enrollments()).toHaveLength(2);
    });

    it('takes one payment when two arrive at once', async () => {
        const answers = await Promise.all([
            pay({ children: bothTakeCreek() }),
            pay({ children: bothTakeCreek() }),
        ]);
        expect(
            answers.filter((answer) => answer && 'enrolled' in answer)
        ).toHaveLength(1);
        expect(await enrollments()).toHaveLength(2);
        expect(await rosterOf('creek')).toHaveLength(2);
    });

    it('never sells more spots than a class has', async () => {
        const other = await createTestUser('other@test.com', 'password123');
        const [ash] = await setUpReadyFamily(other, ['Ash']);
        await seedClass('creek', { max_student_size: 2 });
        const answers = await Promise.all([
            pay({ children: bothTakeCreek() }),
            pay(
                { children: [taking(ash, ['creek'])], expectedTotal: 100 },
                other
            ),
        ]);
        const refusals = answers.filter(
            (answer) => answer && 'refused' in answer
        );
        expect(refusals).toHaveLength(1);
        expect(refusals[0]).toMatchObject({
            refused: { reason: 'classesUnavailable' },
        });
        expect((await rosterOf('creek')).length).toBeLessThanOrEqual(2);
    });

    describe('refuses, and saves nothing', () => {
        afterEach(async () => {
            expect(await enrollments()).toEqual([]);
            expect(await rosterOf('creek')).toEqual([]);
            expect(await getFirestoreDoc('students', fern)).toBeUndefined();
        });

        it('a declined card, and another try works', async () => {
            const children = bothTakeCreek();
            expect(await pay({ children, paymentMethod: DECLINED })).toEqual({
                refused: { reason: 'declined' },
            });
            expect(await pay({ children, paymentMethod: DECLINED })).toEqual({
                refused: { reason: 'declined' },
            });
        });

        it('a fraud rejection, saving the reason without ever sending it', async () => {
            const request = {
                checkoutId: newId(),
                children: bothTakeCreek(),
                paymentMethod: {
                    nonce: 'fake-gateway-rejected-fraud-nonce',
                    deviceData: '{}',
                },
            };
            const answer = { refused: { reason: 'declined' } };
            expect(await pay(request)).toEqual(answer);
            // Answered from the saved record this time.
            expect(await pay(request)).toEqual(answer);

            const saved = await getFirestoreDoc(
                `families/${parent.uid}/checkouts`,
                request.checkoutId
            );
            expect(saved).toMatchObject({
                answer,
                refusal: {
                    status: 'gateway_rejected',
                    gatewayRejectionReason: 'fraud',
                },
            });
        });

        it('one spot left for two children', async () => {
            await seedClass('creek', { max_student_size: 1 });
            expect(await pay({ children: bothTakeCreek() })).toEqual({
                refused: {
                    reason: 'classesUnavailable',
                    classes: [{ id: 'creek', isClosed: false, spotsLeft: 1 }],
                },
            });
        });

        it.each([
            [
                'closed for registration',
                { registration_end_date: daysFromNow(-1) },
            ],
            ['no longer listed', { live: false }],
        ])('a class %s', async (_, change) => {
            await seedClass('creek', change);
            expect(await pay({ children: bothTakeCreek() })).toMatchObject({
                refused: {
                    reason: 'classesUnavailable',
                    classes: [{ id: 'creek', isClosed: true }],
                },
            });
        });

        it('a price that changed', async () => {
            await seedClass('creek', { cost: 120 });
            expect(await pay({ children: bothTakeCreek() })).toEqual({
                refused: { reason: 'priceChanged' },
            });
        });

        it('a free class that now costs something', async () => {
            expect(
                await pay({
                    children: bothTakeCreek(),
                    expectedTotal: 0,
                    paymentMethod: undefined,
                })
            ).toEqual({ refused: { reason: 'priceChanged' } });
        });

        it('details that changed after signing', async () => {
            const { health } = childNamed('Fern');
            await call(parent, 'saveChild', {
                childId: fern,
                changes: { health: { ...health, allergies: 'Wasps' } },
            });
            expect(await pay({ children: bothTakeCreek() })).toEqual({
                refused: { reason: 'notSigned' },
            });
        });

        it('details that were never finished', async () => {
            const { data } = await call<GetFamilyResponse>(
                parent,
                'saveChild',
                { changes: { basics: childNamed('Moss').basics } }
            );
            const moss = data!.children.find((c) => c.firstName === 'Moss')!;
            expect(
                await pay({
                    children: [taking(moss.id, ['creek'])],
                    expectedTotal: 100,
                })
            ).toEqual({
                refused: { reason: 'detailsMissing' },
            });
        });

        it("another family's child", async () => {
            const other = await createTestUser('other@test.com', 'password123');
            const { status } = await call(other, 'checkout', {
                checkoutId: newId(),
                children: [taking(fern, ['creek'])],
                discountCodes: [],
                expectedTotal: 100,
                paymentMethod: CARD,
            });
            expect(status).toBe(403);
        });

        it.each([
            ['no way to pay', { paymentMethod: undefined }],
            ['no children', { children: [] }],
            [
                'a child with no classes',
                { children: [{ childId: 'anyone', classes: [] }] },
            ],
            ['the same child twice', { twice: true }],
            ['an amount below the scale', { amount: 1 }],
            ['an odd class id', { classId: '../students/x' }],
        ])(
            '%s',
            async (
                _,
                { twice, amount, classId, ...change }: Record<string, unknown>
            ) => {
                const child = taking(
                    fern,
                    [(classId as string) ?? 'creek'],
                    amount ? { amount: amount as number } : {}
                );
                const { status } = await call(parent, 'checkout', {
                    checkoutId: newId(),
                    children: twice ? [child, child] : [child],
                    discountCodes: [],
                    expectedTotal: 100,
                    paymentMethod: CARD,
                    ...change,
                });
                expect(status).toBe(400);
            }
        );
    });

    it('refuses a class staff paused, with room left in it, and charges nothing', async () => {
        await seedClass('creek', { paused_for_enrollment: true });
        expect(await pay({ children: bothTakeCreek() })).toEqual({
            refused: {
                reason: 'classesUnavailable',
                classes: [
                    expect.objectContaining({ id: 'creek', isClosed: true }),
                ],
            },
        });
        expect(await enrollments()).toEqual([]);
        expect(await rosterOf('creek')).toEqual([]);
    });

    it('refuses a class the child is already in', async () => {
        await pay({ children: bothTakeCreek() });
        await call(parent, 'signPermissions', {
            name: 'Robin Alder',
            childIds: [fern],
            permissions: [
                { id: 'medical', version: 1 },
                { id: 'liability', version: 1 },
            ],
        });
        expect(
            await pay({
                children: [taking(fern, ['creek'])],
                expectedTotal: 100,
            })
        ).toEqual({
            refused: {
                reason: 'alreadyEnrolled',
                childId: fern,
                classId: 'creek',
            },
        });
    });

    it('enrolls without a payment method when nothing is owed', async () => {
        await seedClass('creek', { cost: 0 });
        expect(
            await pay({
                children: bothTakeCreek(),
                expectedTotal: 0,
                paymentMethod: undefined,
            })
        ).toMatchObject({ enrolled: { total: 0 } });
        expect((await enrollments())[0]).toMatchObject({ transactionId: '' });
    });

    describe('after a checkout that never finished', () => {
        const leaveOne = (secondsAgo: number) =>
            setFirestoreDoc(`families/${parent.uid}/progress`, 'current', {
                paying: {
                    checkoutId: 'never-finished',
                    startedAt: new Date(
                        Date.now() - secondsAgo * 1000
                    ).toISOString(),
                },
                signature: {
                    name: 'Robin Alder',
                    signedAt: new Date().toISOString(),
                    childIds: [fern, wren],
                    permissions: [
                        { id: 'medical', version: 1 },
                        { id: 'liability', version: 1 },
                    ],
                },
            });

        it('waits while it could still be going', async () => {
            await leaveOne(20);
            expect(await pay({ children: bothTakeCreek() })).toEqual({
                refused: { reason: 'inProgress' },
            });
        });

        it("looks for its payment, and goes on when there wasn't one", async () => {
            await leaveOne(600);
            expect(await pay({ children: bothTakeCreek() })).toHaveProperty(
                'enrolled'
            );
        });
    });

    describe('pricing', () => {
        const price = async (
            children: Array<CheckoutChild>,
            discountCodes: Array<string> = []
        ) =>
            (
                await call<PriceCheckoutResponse>(parent, 'priceCheckout', {
                    children,
                    discountCodes,
                })
            ).data!;

        beforeEach(async () => {
            await setFirestoreDoc('discounts', 'multi', {
                code: 'TWOPLUS',
                type: 'buy-x-class-type-percent',
                active: true,
                percent: 10,
                minimum: 2,
                classTypes: ['Standard'],
            });
            await setFirestoreDoc('discounts', 'code', {
                code: 'THIRD',
                type: 'percent',
                active: true,
                percent: 33.333,
            });
        });

        it('adds up to the cent', async () => {
            await setFirestoreDoc('discounts', 'multi', { active: false });
            const { total, children } = await price(bothTakeCreek(), ['THIRD']);
            expect(children.map((child) => child.total)).toEqual([
                66.67, 66.67,
            ]);
            expect(total).toBe(133.34);
        });

        it('leaves out a code that does not exist', async () => {
            const { children } = await price(
                [taking(fern, ['creek'])],
                ['NOPE']
            );
            expect(children[0].discounts.map(({ code }) => code)).toEqual([
                'TWOPLUS',
            ]);
        });

        it('charges what was chosen on a sliding scale, and options', async () => {
            await seedClass('slide', {
                payment_range_lowest: 60,
                payment_range_highest: 140,
                additional_options: [
                    {
                        id: 'early',
                        description: 'Early',
                        cost: 5,
                        students: [],
                    },
                ],
            });
            const children = [
                taking(fern, ['slide'], { amount: 60, optionIds: ['early'] }),
            ];
            expect((await price(children)).total).toBe(65);
            expect(await pay({ children, expectedTotal: 65 })).toHaveProperty(
                'enrolled'
            );
            const [{ id, data }] = await listFirestoreDocs('enrollment');
            sendEnrollmentEmail(id, data);
            const receipt = (await listFirestoreDocs('mail'))
                .map(
                    ({ data }) =>
                        data['message'] as { messageId?: string; text: string }
                )
                .find(({ messageId }) =>
                    messageId?.includes(`enrollment-${id}.`)
                )?.text;
            expect(receipt).toContain('Base registration: $60.00');
            expect(receipt).toContain('+ Early: +$5.00');
            expect(receipt).toContain('Total: $65.00');
            expect(receipt).not.toContain('Other Adjustments');

            const slide = await getFirestoreDoc(CLASSES, 'slide');
            expect(slide?.['additional_options']).toMatchObject([
                {
                    id: 'early',
                    students: [expect.stringContaining(`students/${fern}`)],
                },
            ]);

            // A price typed into the database as text can't stop the email.
            await seedClass('slide', {
                additional_options: [
                    {
                        id: 'early',
                        description: 'Early',
                        cost: '5',
                        students: [],
                    },
                ],
            });
            sendEnrollmentEmail('price-as-text', data);
            const texts = (await listFirestoreDocs('mail')).map(
                ({ data }) =>
                    data['message'] as { messageId?: string; text: string }
            );
            expect(
                texts.find(({ messageId }) =>
                    messageId?.includes('enrollment-price-as-text.')
                )?.text
            ).toContain('+ Early: +$5.00');
        });

        it('puts options kept in their own collection on the roster too', async () => {
            await setFirestoreDoc(
                `${CLASSES}/creek/additional_options`,
                'late',
                {
                    description: 'Late pickup',
                    cost: 10,
                    students: [new FirestoreRef('students/someone')],
                }
            );
            await pay({
                children: [taking(wren, ['creek'], { optionIds: ['late'] })],
                expectedTotal: 110,
            });
            const option = await getFirestoreDoc(
                `${CLASSES}/creek/additional_options`,
                'late'
            );
            expect(option?.['students']).toEqual([
                expect.stringContaining('students/someone'),
                expect.stringContaining(`students/${wren}`),
            ]);
        });
    });

    describe('a multi-class discount for the whole family', () => {
        const shared = (amount: number) => [
            { code: 'FAMILY', amount, isShared: true },
        ];
        const setMinimum = (minimum: number, percent = 10) =>
            setFirestoreDoc('discounts', 'multi', {
                code: 'FAMILY',
                type: 'buy-x-class-type-percent',
                active: true,
                percent,
                minimum,
                classTypes: ['Standard'],
            });
        const price = async (children: Array<CheckoutChild>) =>
            (
                await call<PriceCheckoutResponse>(parent, 'priceCheckout', {
                    children,
                    discountCodes: [],
                })
            ).data!;
        const bothTakeBoth = () => [
            taking(fern, ['creek', 'pond']),
            taking(wren, ['creek', 'pond']),
        ];

        it('counts two children in two classes as four', async () => {
            await setMinimum(4);
            const { total, children } = await price(bothTakeBoth());
            expect(children).toEqual([
                { total: 162, originalTotal: 180, discounts: shared(18) },
                { total: 162, originalTotal: 180, discounts: shared(18) },
            ]);
            expect(total).toBe(324);

            await setMinimum(5);
            expect((await price(bothTakeBoth())).total).toBe(360);
        });

        it('counts two children in the same class as two', async () => {
            await setMinimum(2);
            expect((await price(bothTakeCreek())).total).toBe(180);
            expect((await price([taking(fern, ['creek'])])).total).toBe(100);
        });

        it('still counts for one child alone, as before', async () => {
            await setMinimum(2);
            expect(await price([taking(fern, ['creek', 'pond'])])).toEqual({
                total: 162,
                children: [
                    {
                        total: 162,
                        originalTotal: 180,
                        discounts: [{ code: 'FAMILY', amount: 18 }],
                    },
                ],
            });
        });

        it("isn't shared by a child with nothing eligible", async () => {
            await setMinimum(2);
            await seedClass('camp', { cost: 50, class_type: 'Camp' });
            const { children } = await price([
                taking(fern, ['creek', 'pond']),
                taking(wren, ['camp']),
            ]);
            expect(children.map(({ total }) => total)).toEqual([162, 50]);
            expect(children[0].discounts[0]).not.toHaveProperty('isShared');
        });

        it('leaves bundles to one child taking the whole set', async () => {
            await setMinimum(3);
            await setFirestoreDoc(`semesters/${SEMESTER}/groups`, 'day', {
                name: 'Full day',
                cost: 150,
                classIds: ['creek', 'pond'],
                classes: ['creek', 'pond'].map(
                    (id) => new FirestoreRef(`${CLASSES}/${id}`)
                ),
            });
            // Half each is no bundle, and only two places.
            const halves = await price([
                taking(fern, ['creek']),
                taking(wren, ['pond']),
            ]);
            expect(halves.total).toBe(180);
            // Its classes count, and its price is discounted.
            const { children } = await price([
                taking(fern, ['creek', 'pond']),
                taking(wren, ['pond']),
            ]);
            expect(children.map(({ total }) => total)).toEqual([135, 72]);
        });

        it('keeps shares exact when the percent is awkward', async () => {
            await setMinimum(2, 33.333);
            await seedClass('creek', { cost: 33.35 });
            const children = bothTakeCreek();
            const { total, children: shares } = await price(children);
            expect(shares.map((share) => share.total)).toEqual([22.23, 22.23]);
            expect(total).toBe(44.46);
            expect(await pay({ children, expectedTotal: 44.46 })).toMatchObject(
                { enrolled: { total: 44.46 } }
            );
            expect((await enrollments()).map((e) => e['finalCost'])).toEqual([
                22.23, 22.23,
            ]);
        });

        describe('when some of it is cancelled', () => {
            const idOf = async (childId: string) =>
                (await enrollments()).find((e) => e['studentId'] === childId)!
                    .id;
            const preview = async (childId: string, classId: string) =>
                (
                    await call<{
                        recalculatedCost: number;
                        suggestedRefund: number;
                    }>(admin, 'previewPartialRevoke', {
                        enrollmentId: await idOf(childId),
                        classIdsToRevoke: [classId],
                    })
                ).data;

            beforeEach(async () => {
                await setMinimum(4);
                expect(
                    await pay({ children: bothTakeBoth(), expectedTotal: 324 })
                ).toHaveProperty('enrolled');
            });

            it('refunds what was paid for that child, and the others keep theirs', async () => {
                const { data } = await call<{ refundAmount: number }>(
                    admin,
                    'revokeEnrollment',
                    { enrollmentId: await idOf(wren) }
                );
                expect(data?.refundAmount).toBe(162);
                expect(
                    (await enrollments()).find((e) => e['studentId'] === fern)
                ).toMatchObject({ status: 'enrolled', finalCost: 162 });
            });

            it('suggests the discounted price of one class, and keeps the discount on the rest', async () => {
                expect(await preview(fern, 'pond')).toMatchObject({
                    recalculatedCost: 90,
                    suggestedRefund: 72,
                });
            });
        });

        it('prices the rest alone when one child reached it alone, as before', async () => {
            await setMinimum(2);
            await pay({
                children: [taking(fern, ['creek', 'pond'])],
                expectedTotal: 162,
            });
            const [{ id }] = await enrollments();
            const { data } = await call(admin, 'previewPartialRevoke', {
                enrollmentId: id,
                classIdsToRevoke: ['pond'],
            });
            expect(data).toMatchObject({
                recalculatedCost: 100,
                suggestedRefund: 62,
            });
        });
    });

    describe('refunding one child', () => {
        const refund = (data: RevokeEnrollmentRequest) =>
            call<{ refundAmount: number }>(admin, 'revokeEnrollment', data);
        const idOf = async (childId: string) =>
            (await enrollments()).find((e) => e['studentId'] === childId)!.id;
        const finance = async () => {
            const { data } = await call<{
                transactions: Array<FinanceTransaction>;
            }>(admin, 'getFinanceTransactions', {
                from: new Date(Date.now() - 86_400_000).toISOString(),
                to: new Date(Date.now() + 86_400_000).toISOString(),
            });
            return Object.fromEntries(
                data!.transactions.map((t) => [
                    t.details,
                    { amount: t.amount, refunded: t.refundedAmount },
                ])
            );
        };

        beforeEach(async () => {
            await pay({
                children: [
                    taking(fern, ['creek', 'pond']),
                    taking(wren, ['creek']),
                ],
                expectedTotal: 280,
            });
        });

        it("leaves the other child's enrollment and money alone", async () => {
            await refund({ enrollmentId: await idOf(wren) });
            const saved = await enrollments();
            expect(saved.find((e) => e['studentId'] === wren)).toMatchObject({
                status: 'revoked',
                refundedAmount: 100,
            });
            expect(saved.find((e) => e['studentId'] === fern)).toMatchObject({
                status: 'enrolled',
                finalCost: 180,
            });
            expect(await rosterOf('creek')).toEqual([fern]);
            expect(await finance()).toEqual({
                'Student: Fern Alder': { amount: 180, refunded: 0 },
                'Student: Wren Alder': { amount: 100, refunded: 100 },
            });
        });

        it('for one class keeps what was paid, minus the refund', async () => {
            await refund({
                enrollmentId: await idOf(fern),
                classIdsToRevoke: ['pond'],
                refundAmount: 80,
            });
            expect(
                (await enrollments()).find((e) => e['studentId'] === fern)
            ).toMatchObject({ status: 'enrolled', finalCost: 100 });
            expect((await finance())['Student: Fern Alder']).toEqual({
                amount: 180,
                refunded: 80,
            });
        });

        it('happens once when clicked twice', async () => {
            const enrollmentId = await idOf(wren);
            const statuses = (
                await Promise.all([
                    refund({ enrollmentId }),
                    refund({ enrollmentId }),
                ])
            ).map(({ status }) => status);
            expect(statuses.filter((status) => status === 200)).toHaveLength(1);
            expect(
                (await enrollments()).find((e) => e['studentId'] === wren)
            ).toMatchObject({ refundedAmount: 100 });
        });

        it.each([180.01, -5])(
            "refuses $%d, which isn't theirs to refund",
            async (refundAmount) => {
                const { status } = await refund({
                    enrollmentId: await idOf(fern),
                    refundAmount,
                });
                expect(status).toBe(400);
                expect(
                    (await enrollments()).find((e) => e['studentId'] === fern)
                ).toMatchObject({ status: 'enrolled', finalCost: 180 });
            }
        );
    });
});
