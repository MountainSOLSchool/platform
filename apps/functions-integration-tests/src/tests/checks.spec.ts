import type { SemesterEnrollment } from '@sol/classes/domain';
import type {
    CheckAnswer,
    CheckoutRequest,
    CheckoutResponse,
    FinanceTransaction,
    GetFamilyResponse,
    GetChecksResponse,
    PriceCheckoutResponse,
    RevokeEnrollmentRequest,
    RevokeEnrollmentResponse,
} from '@sol/ts/firebase/api-types';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreTimestamp,
    listFirestoreDocs,
    sendEnrollmentEmail,
    setFirestoreDoc,
    setUpReadyFamily,
} from '../utils';
import type { TestUser } from '../utils';
import { ADMIN_USER } from '../fixtures';

const SEMESTER = 'check-semester';
const CHECKOUT_ID = 'check-checkout-1';
const CARD = { nonce: 'fake-valid-nonce', deviceData: '{}' };
const DAY_MS = 86_400_000;
const schoolDay = (days: number) =>
    new Date(Date.now() + days * DAY_MS).toLocaleDateString('en-CA', {
        timeZone: 'America/New_York',
    });
const daysFromNow = (days: number) =>
    new FirestoreTimestamp(new Date(Date.now() + days * DAY_MS));
const PAY_TO = 'Sample School';
const MAIL_TO = 'PO Box 1\nSampletown';

describe('Paying by check', () => {
    let parent: TestUser;
    let admin: TestUser;
    let fern: string;
    let wren: string;

    const call = <T>(user: TestUser, functionName: string, data?: object) =>
        callFunction<object, T>({ functionName, idToken: user.idToken, data });
    const setInstructions = (instructions: object) =>
        call(admin, 'checks/saveCheckInstructions', instructions);
    const seedCode = (change: object = {}) =>
        setFirestoreDoc('discounts', 'check', {
            code: 'MAILIT',
            type: 'pay-by-check',
            active: true,
            ...change,
        });
    const seedClass = (id: string, cost: number, startsIn = 40) =>
        setFirestoreDoc(`semesters/${SEMESTER}/classes`, id, {
            name: id,
            description: '',
            live: true,
            cost,
            class_type: 'Standard',
            max_student_size: 10,
            students: [],
            instructors: [],
            start: daysFromNow(startsIn),
            end: daysFromNow(80),
            registration_end_date: daysFromNow(39),
        });
    const taking = (childId: string, ids: Array<string>) => ({
        childId,
        classes: ids.map((id) => ({
            id,
            semesterId: SEMESTER,
            optionIds: [],
        })),
    });
    /** Fern takes both ($180), Wren takes one ($100). */
    const order = (discountCodes = ['MAILIT']) => ({
        children: [taking(fern, ['creek', 'pond']), taking(wren, ['creek'])],
        discountCodes,
    });
    const price = async (discountCodes?: Array<string>) =>
        (
            await call<PriceCheckoutResponse>(
                parent,
                'priceCheckout',
                order(discountCodes)
            )
        ).data!;
    const enroll = async (change: Partial<CheckoutRequest> = {}) =>
        (
            await call<CheckoutResponse>(parent, 'checkout', {
                ...order(),
                checkoutId: CHECKOUT_ID,
                expectedTotal: 280,
                isByCheck: true,
                ...change,
            })
        ).data;
    const enrollments = async () =>
        (await listFirestoreDocs('enrollment')).map(({ id, data }) => ({
            id,
            ...data,
        })) as Array<{ id: string; [field: string]: unknown }>;
    const enrollmentOf = async (childId: string) =>
        (await enrollments()).find((e) => e['studentId'] === childId)!;
    const checks = async () =>
        (await call<GetChecksResponse>(admin, 'checks/getChecks')).data!.checks;
    const receive = (change: object = {}) =>
        call<CheckAnswer>(admin, 'checks/markCheckReceived', {
            checkoutId: CHECKOUT_ID,
            amount: 280,
            receivedOn: schoolDay(0),
            number: '1042',
            ...change,
        });
    const undo = async () =>
        (
            await call<CheckAnswer>(admin, 'checks/undoCheckReceived', {
                checkoutId: CHECKOUT_ID,
            })
        ).data;
    const cancel = async (
        childId: string,
        request: Partial<RevokeEnrollmentRequest>
    ) =>
        (
            await call<RevokeEnrollmentResponse>(admin, 'revokeEnrollment', {
                enrollmentId: (await enrollmentOf(childId)).id,
                ...request,
            })
        ).data;
    const finance = async () =>
        (
            await call<{ transactions: Array<FinanceTransaction> }>(
                admin,
                'getFinanceTransactions',
                {
                    from: new Date(Date.now() - 3 * DAY_MS).toISOString(),
                    to: new Date(Date.now() + 2 * DAY_MS).toISOString(),
                }
            )
        ).data!.transactions;

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        await setFirestoreDoc('config', 'newEnrollment', { isOpen: true });
        await setFirestoreDoc('config', 'activeSemester', { id: SEMESTER });
        parent = await createTestUser('parent@test.com', 'password123');
        admin = await createTestUser(ADMIN_USER.email, ADMIN_USER.password);
        for (const role of ['admins', 'finance_users']) {
            await setFirestoreDoc(role, admin.uid, { userId: admin.uid });
        }
        await seedClass('creek', 100);
        await seedClass('pond', 80);
        await seedCode();
        await setInstructions({ payTo: PAY_TO, mailTo: MAIL_TO });
        [fern, wren] = await setUpReadyFamily(parent, ['Fern', 'Wren']);
    });

    describe('at checkout', () => {
        it('is offered with a code, for the full amount', async () => {
            expect(await price()).toMatchObject({
                total: 280,
                check: {
                    code: 'MAILIT',
                    payTo: PAY_TO,
                    mailTo: MAIL_TO,
                    dueOn: schoolDay(14),
                },
            });
        });

        it('is due by the first day of class when that is sooner', async () => {
            await seedClass('pond', 80, 5);
            expect((await price()).check?.dueOn).toBe(schoolDay(5));
        });

        it('keeps other discounts', async () => {
            await setFirestoreDoc('discounts', 'half', {
                code: 'HALF',
                type: 'percent',
                active: true,
                percent: 50,
            });
            const { total, check } = await price(['MAILIT', 'HALF']);
            expect(total).toBe(140);
            expect(check).toBeDefined();
        });

        it.each([
            ['without the code', () => price([])],
            [
                'with the code switched off',
                async () => {
                    await seedCode({ active: false });
                    return await price();
                },
            ],
            [
                'before staff write where to send it',
                async () => {
                    await setInstructions({ payTo: PAY_TO, mailTo: ' ' });
                    return await price();
                },
            ],
        ])('is not offered %s', async (_, getPrice) => {
            const { total, check } = await getPrice();
            expect(total).toBe(280);
            expect(check).toBeUndefined();
        });

        it('enrolls everyone, owing their own share, with nothing paid', async () => {
            expect(await enroll()).toEqual({
                enrolled: {
                    total: 280,
                    email: 'parent@test.com',
                    check: {
                        payTo: PAY_TO,
                        mailTo: MAIL_TO,
                        dueOn: schoolDay(14),
                    },
                },
            });
            const owed = {
                status: 'enrolled',
                transactionId: '',
                checkoutId: CHECKOUT_ID,
                check: { dueOn: schoolDay(14) },
            };
            expect(await enrollmentOf(fern)).toMatchObject({
                ...owed,
                finalCost: 180,
                discounts: [],
            });
            expect(await enrollmentOf(wren)).toMatchObject({
                ...owed,
                finalCost: 100,
            });
            expect(await finance()).toEqual([]);
        });

        it('never turns a card into a check, or a check into nothing', async () => {
            const refused = { refused: { reason: 'priceChanged' } };
            expect(
                await enroll({ isByCheck: false, paymentMethod: CARD })
            ).toEqual(refused);
            expect(await enroll({ discountCodes: [] })).toEqual(refused);
            await seedCode({ active: false });
            expect(await enroll()).toEqual(refused);
            expect(await enrollments()).toEqual([]);
        });

        it('sends an email that says what is due, not that it was paid', async () => {
            await enroll();
            for (const { id, data } of await listFirestoreDocs('enrollment')) {
                sendEnrollmentEmail(id, data);
            }
            const emails = (await listFirestoreDocs('mail'))
                .map(
                    ({ data }) =>
                        data['message'] as {
                            messageId?: string;
                            text: string;
                            html: string;
                        }
                )
                .filter(({ messageId }) => messageId?.includes('enrollment-'));
            expect(emails.length).toBeGreaterThanOrEqual(2);
            for (const { text, html } of emails) {
                expect(text).toContain('$280.00');
                expect(text).toContain('One check covers everyone');
                expect(text).toContain(`Make it out to: ${PAY_TO}`);
                expect(text).toContain('Nothing has been paid yet');
                expect(text).not.toContain('Transaction ID');
                expect(text).not.toContain('receipt');
                expect(html).toContain('PO Box 1<br>Sampletown');
            }
        });
    });

    describe('for staff', () => {
        beforeEach(async () => {
            await enroll();
        });

        it('lists one check for both children', async () => {
            const [check, ...others] = await checks();
            expect(others).toEqual([]);
            expect(check).toMatchObject({
                checkoutId: CHECKOUT_ID,
                amount: 280,
                returned: 0,
                dueOn: schoolDay(14),
                payerName: 'Robin Alder',
                email: 'robin@test.com',
            });
            expect(check.received).toBeUndefined();
            expect(check.children).toEqual(
                expect.arrayContaining([
                    {
                        name: 'Fern Alder',
                        classes: ['creek', 'pond'],
                        amount: 180,
                    },
                    { name: 'Wren Alder', classes: ['creek'], amount: 100 },
                ])
            );
        });

        it('records who received it, and only then counts it in Finance', async () => {
            expect((await receive()).data).toEqual({ isDone: true });
            expect((await enrollmentOf(fern))['check']).toMatchObject({
                received: {
                    on: schoolDay(0),
                    number: '1042',
                    by: ADMIN_USER.email,
                    at: expect.any(String),
                },
            });
            expect((await checks())[0].received).toMatchObject({
                number: '1042',
                by: ADMIN_USER.email,
            });
            const rows = await finance();
            expect(rows).toHaveLength(2);
            expect(rows).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        amount: 180,
                        refundedAmount: 0,
                        method: 'check',
                        payerName: 'Robin Alder',
                        details: 'Student: Fern Alder, Check 1042',
                    }),
                ])
            );
        });

        it('is received once, for the amount that was shown', async () => {
            const changed = { refused: 'changed' };
            expect((await receive({ amount: 100 })).data).toEqual(changed);
            const answers = await Promise.all([receive(), receive()]);
            expect(answers.map(({ data }) => data)).toEqual(
                expect.arrayContaining([{ isDone: true }, changed])
            );
        });

        it.each([
            ['a day that has not come', { receivedOn: schoolDay(2) }],
            ['a day that does not exist', { receivedOn: '2026-02-30' }],
            ['no checkout', { checkoutId: '' }],
        ])('refuses %s', async (_, change) => {
            expect((await receive(change)).status).toBe(400);
        });

        it('can be undone, keeping a record', async () => {
            await receive();
            expect(await undo()).toEqual({ isDone: true });
            expect((await checks())[0].received).toBeUndefined();
            expect(await finance()).toEqual([]);
            expect((await enrollmentOf(wren))['check']).toMatchObject({
                undone: [{ number: '1042', undoneBy: ADMIN_USER.email }],
            });
        });

        it('reminds the family once a day, and not after it arrives', async () => {
            const remind = async () =>
                (
                    await call<CheckAnswer>(admin, 'checks/sendCheckReminder', {
                        checkoutId: CHECKOUT_ID,
                    })
                ).data;
            const answers = await Promise.all([remind(), remind()]);
            expect(answers).toEqual(
                expect.arrayContaining([
                    { isDone: true },
                    { refused: 'remindedToday' },
                ])
            );
            const reminders = (await listFirestoreDocs('mail')).filter(
                ({ id }) => id.startsWith('check-reminder')
            );
            expect(reminders).toHaveLength(1);
            expect(reminders[0].data).toMatchObject({
                to: 'parent@test.com',
                message: { text: expect.stringContaining('$280.00') },
            });
            expect((await checks())[0].remindedAt).toBeDefined();
            await receive();
            expect(await remind()).toEqual({ refused: 'changed' });
        });

        it('tells families and the Enrollments page, but not who recorded it', async () => {
            const { data: before } = await call<Array<SemesterEnrollment>>(
                admin,
                'adminEnrollments'
            );
            expect(before).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        studentName: 'Fern Alder',
                        check: { dueOn: schoolDay(14) },
                        paidTogetherWith: ['Wren Alder'],
                    }),
                ])
            );
            await receive();
            const { data: mine } = await call<Array<SemesterEnrollment>>(
                parent,
                'enrollments'
            );
            expect(mine?.[0].check).toEqual({
                dueOn: schoolDay(14),
                receivedOn: schoolDay(0),
            });
        });
    });

    describe('when cancelled', () => {
        beforeEach(async () => {
            await enroll();
        });

        it('before it arrives, that child is no longer owed for', async () => {
            expect(
                await cancel(wren, { refundAmount: 0, isCheckReceived: false })
            ).toMatchObject({ success: true, refunded: false });
            expect(await enrollmentOf(wren)).toMatchObject({
                status: 'revoked',
                refundedAmount: 0,
            });
            const [check] = await checks();
            expect(check).toMatchObject({ amount: 180 });
            expect(check.children).toHaveLength(1);

            await cancel(fern, { isCheckReceived: false });
            expect(await checks()).toEqual([]);
            expect(await finance()).toEqual([]);
        });

        it.each([
            ['kept', 'before it arrives', false, false],
            ['removed', 'before it arrives', false, true],
            ['kept', 'after it arrives', true, false],
            ['removed', 'after it arrives', true, true],
        ])(
            "the family's access is %s when cancelled %s",
            async (access, _, isCheckReceived, removesAccess) => {
                if (isCheckReceived) await receive();
                expect(
                    await cancel(wren, {
                        refundAmount: 100,
                        isCheckReceived,
                        removesAccess,
                    })
                ).toMatchObject({ success: true, refunded: false });
                expect(await enrollmentOf(wren)).toMatchObject({
                    status: 'revoked',
                    childAccess: access,
                    refundedAmount: isCheckReceived ? 100 : 0,
                });
                const { data } = await call<GetFamilyResponse>(
                    parent,
                    'getFamily'
                );
                const ids = data!.children.map(({ id }) => id);
                expect(ids).toContain(fern);
                expect(ids.includes(wren)).toBe(!removesAccess);
            }
        );

        it('for one class before it arrives, they owe less', async () => {
            await cancel(fern, {
                classIdsToRevoke: ['pond'],
                refundAmount: 80,
                isCheckReceived: false,
            });
            const saved = await enrollmentOf(fern);
            expect(saved).toMatchObject({ finalCost: 100 });
            expect(saved).not.toHaveProperty('paidAmount');
            expect(saved).not.toHaveProperty('refundedAmount');
            await receive({ amount: 200 });
            expect(
                (await finance()).map(({ amount, refundedAmount }) => [
                    amount,
                    refundedAmount,
                ])
            ).toEqual([
                [100, 0],
                [100, 0],
            ]);
        });

        it('after it arrives, records what staff gave back', async () => {
            await receive();
            expect(
                await cancel(wren, {
                    refundAmount: 90,
                    isCheckReceived: true,
                })
            ).toMatchObject({ success: true, refunded: false });
            expect((await checks())[0]).toMatchObject({
                amount: 280,
                returned: 90,
            });
            const row = (await finance()).find(({ details }) =>
                details.includes('Wren')
            );
            expect(row).toMatchObject({ amount: 100, refundedAmount: 90 });
            expect(await undo()).toEqual({ refused: 'moneyReturned' });
        });

        it('refuses if the check arrived since the page loaded', async () => {
            await receive();
            const refused = { refused: { reason: 'checkChanged' } };
            expect(await cancel(wren, { isCheckReceived: false })).toEqual(
                refused
            );
            expect(await cancel(wren, {})).toEqual(refused);
            expect(await enrollmentOf(wren)).toMatchObject({
                status: 'enrolled',
            });
        });
    });
});
