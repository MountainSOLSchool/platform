import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreTimestamp,
    getFirestoreDoc,
    listFirestoreDocs,
    setFirestoreDoc,
    studentForm,
    setUpReadyFamily,
} from '../utils';
import type { TestUser } from '../utils';
import {
    DECLINE_AMOUNT,
    describeSandbox,
    EXPECTED_PURPOSE,
    expectSaleAccepted,
    findTransaction,
    NONCES,
    PAYMENT_FORM_CATEGORY,
    RUN_TAG,
    saleAmount,
    sandboxGateway,
    waitUntilFound,
} from './sandbox-env';

/**
 * Calls the payment endpoints against the real Braintree sandbox (the
 * emulator runs with BRAINTREE_SANDBOX_IN_EMULATOR=true) and checks what
 * Braintree actually recorded, not just what our function returned.
 */

const SUBMITTED = 'submitted_for_settlement';

const AMOUNTS = {
    donate: saleAmount(30),
    donateWithoutMemo: saleAmount(60),
    donateWithVenmo: saleAmount(90),
    // donateVenmo refuses more than $249.
    donateVenmo: saleAmount(210),
    medicClass: saleAmount(300),
    paidClass: saleAmount(330),
    duplicate: saleAmount(480),
    checkoutFirstChild: saleAmount(360),
    checkoutSecondChild: saleAmount(390),
    lostCheckout: saleAmount(450),
    applePay: saleAmount(510),
    googlePay: saleAmount(540),
};

interface PaymentSuccess {
    success: true;
    paymentId: string;
    transactionId: string;
    amount: number;
}

interface DonationSuccess {
    success: true;
    donationId: string;
    transactionId: string;
    amount: number;
}

interface FailureBody {
    success: false;
    errors?: string[];
    message?: string;
    error?: string;
}

function servicePayment(overrides: Record<string, unknown> = {}) {
    return {
        amount: 25.5,
        paymentMethodNonce: NONCES.card,
        deviceData: '{}',
        paymentMethodType: 'CreditCard',
        payerName: 'Sandbox Payer',
        payerEmail: 'sandbox-payer@test.com',
        payerAddress: '123 Test St, Testville CO',
        purpose: `Field trip fee ${RUN_TAG}`,
        categoryId: PAYMENT_FORM_CATEGORY,
        invoiceNumber: `${RUN_TAG}-invoice`,
        ...overrides,
    };
}

function donation(overrides: Record<string, unknown> = {}) {
    return {
        amount: AMOUNTS.donate,
        paymentMethodNonce: NONCES.card,
        deviceData: '{}',
        paymentMethodType: 'CreditCard',
        donorName: 'Sandbox Donor',
        donorEmail: 'sandbox-donor@test.com',
        memo: `In honor of ${RUN_TAG}`,
        ...overrides,
    };
}

describeSandbox('Braintree sandbox: payment endpoints', () => {
    beforeAll(async () => {
        await clearFirestoreEmulator();
    });

    describe('payment (Make Payment)', () => {
        it('records the sale in Braintree with amount, purpose, note and orderId', async () => {
            const request = servicePayment();
            const response = await callFunction<unknown, PaymentSuccess>({
                functionName: 'payment',
                data: request,
            });
            await expectSaleAccepted(response, 'payment', request.amount);

            const { transactionId, paymentId } = response.data!;
            const txn = await findTransaction(transactionId);
            expect(txn.amount).toBe('25.50');
            expect(txn.status).toBe(SUBMITTED);
            expect(txn.paymentInstrumentType).toBe('credit_card');
            expect(txn.orderId).toBe(request.invoiceNumber);
            expect(txn.customer.email).toBe(request.payerEmail);
            expect(txn.customFields).toEqual({
                purpose: EXPECTED_PURPOSE.payment,
                note: request.purpose,
            });

            const record = await getFirestoreDoc('payments', paymentId);
            expect(record).toMatchObject({
                status: 'completed',
                transactionId,
                paymentType: 'service_payment',
            });
        });

        it('returns 400 and marks the record failed when Braintree refuses the nonce', async () => {
            await expectDeclinedPayment(
                'payment',
                servicePayment({
                    amount: 26.5,
                    paymentMethodNonce: NONCES.consumed,
                    invoiceNumber: `${RUN_TAG}-declined-nonce`,
                }),
                undefined
            );
        });

        it('returns 400 and marks the record failed for a decline amount', async () => {
            await expectDeclinedPayment(
                'payment',
                servicePayment({
                    amount: DECLINE_AMOUNT,
                    invoiceNumber: `${RUN_TAG}-declined-amount`,
                }),
                processorDecline(DECLINE_AMOUNT)
            );
        });

        it('saves why Braintree rejected a duplicate, without telling the payer', async () => {
            const request = servicePayment({
                amount: AMOUNTS.duplicate,
                payerEmail: 'sandbox-duplicate@test.com',
                invoiceNumber: `${RUN_TAG}-duplicate`,
            });
            const first = await callFunction<unknown, PaymentSuccess>({
                functionName: 'payment',
                data: request,
            });
            await expectSaleAccepted(first, 'payment', AMOUNTS.duplicate);

            await expectDeclinedPayment('payment', request, {
                status: 'gateway_rejected',
                gatewayRejectionReason: 'duplicate',
            });
        });
    });

    describe('donate', () => {
        it('records a card donation with purpose and note, and no orderId', async () => {
            const request = donation();
            const response = await callFunction<unknown, DonationSuccess>({
                functionName: 'donate',
                data: request,
            });
            await expectSaleAccepted(response, 'donate', AMOUNTS.donate);

            const { transactionId, donationId } = response.data!;
            const txn = await findTransaction(transactionId);
            expect(txn.amount).toBe(AMOUNTS.donate.toFixed(2));
            expect(txn.status).toBe(SUBMITTED);
            expect(txn.orderId).toBeFalsy();
            expect(txn.customFields).toEqual({
                purpose: EXPECTED_PURPOSE.donate,
                note: request.memo,
            });

            const record = await getFirestoreDoc('payments', donationId);
            expect(record).toMatchObject({
                status: 'completed',
                transactionId,
                paymentType: 'donation',
            });
        });

        it('omits the note custom field when there is no memo', async () => {
            const response = await callFunction<unknown, DonationSuccess>({
                functionName: 'donate',
                data: donation({
                    memo: undefined,
                    amount: AMOUNTS.donateWithoutMemo,
                }),
            });
            await expectSaleAccepted(
                response,
                'donate without memo',
                AMOUNTS.donateWithoutMemo
            );

            const txn = await findTransaction(response.data!.transactionId);
            expect(txn.customFields).toEqual({
                purpose: EXPECTED_PURPOSE.donate,
            });
        });

        it('records a Venmo donation through the donate endpoint', async () => {
            const response = await callFunction<unknown, DonationSuccess>({
                functionName: 'donate',
                data: donation({
                    paymentMethodNonce: NONCES.venmo,
                    paymentMethodType: 'VenmoAccount',
                    amount: AMOUNTS.donateWithVenmo,
                }),
            });
            await expectSaleAccepted(
                response,
                'donate (Venmo)',
                AMOUNTS.donateWithVenmo
            );

            const txn = await findTransaction(response.data!.transactionId);
            expect(txn.paymentInstrumentType).toBe('venmo_account');
            expect(txn.amount).toBe(AMOUNTS.donateWithVenmo.toFixed(2));
            expect(txn.status).toBe(SUBMITTED);
        });

        it.each([
            {
                name: 'Apple Pay',
                nonce: NONCES.applePay,
                type: 'ApplePayCard',
                instrument: 'apple_pay_card',
                method: 'apple_pay',
                amount: AMOUNTS.applePay,
            },
            {
                name: 'Google Pay',
                nonce: NONCES.googlePay,
                type: 'AndroidPayCard',
                instrument: 'android_pay_card',
                method: 'google_pay',
                amount: AMOUNTS.googlePay,
            },
        ])(
            'records $name as itself, and refunds part of it',
            async ({ name, nonce, type, instrument, method, amount }) => {
                const response = await callFunction<unknown, DonationSuccess>({
                    functionName: 'donate',
                    data: donation({
                        paymentMethodNonce: nonce,
                        paymentMethodType: type,
                        amount,
                    }),
                });
                await expectSaleAccepted(response, `donate (${name})`, amount);

                const { transactionId, donationId } = response.data!;
                const txn = await findTransaction(transactionId);
                expect(txn.paymentInstrumentType).toBe(instrument);
                expect(txn.amount).toBe(amount.toFixed(2));
                expect(
                    await getFirestoreDoc('payments', donationId)
                ).toMatchObject({ status: 'completed', paymentMethod: method });

                await sandboxGateway().testing.settle(transactionId);
                const refund = await sandboxGateway().transaction.refund(
                    transactionId,
                    '10.00'
                );
                expect(refund.success).toBe(true);
            }
        );

        it('returns 400 and marks the record failed for a declined card', async () => {
            await expectDeclinedPayment(
                'donate',
                donation({ amount: DECLINE_AMOUNT + 1 }),
                processorDecline(DECLINE_AMOUNT + 1)
            );
        });
    });

    describe('donateVenmo', () => {
        it('records a Venmo donation with the donation category', async () => {
            const memo = `Venmo memo ${RUN_TAG}`;
            const response = await callFunction<unknown, DonationSuccess>({
                functionName: 'donateVenmo',
                data: {
                    amount: AMOUNTS.donateVenmo,
                    paymentMethodNonce: NONCES.venmo,
                    deviceData: '{}',
                    memo,
                },
            });
            await expectSaleAccepted(
                response,
                'donateVenmo',
                AMOUNTS.donateVenmo
            );

            const { transactionId, donationId } = response.data!;
            const txn = await findTransaction(transactionId);
            expect(txn.amount).toBe(AMOUNTS.donateVenmo.toFixed(2));
            expect(txn.status).toBe(SUBMITTED);
            expect(txn.paymentInstrumentType).toBe('venmo_account');
            expect(txn.customFields).toEqual({
                purpose: EXPECTED_PURPOSE.donateVenmo,
                note: memo,
            });

            const record = await getFirestoreDoc('donations', donationId);
            expect(record).toMatchObject({
                status: 'completed',
                transactionId,
            });
        });

        // Venmo has no in-range decline amount (donateVenmo caps at $249), so
        // a consumed nonce stands in for a sale Braintree refuses.
        it('returns 400 and marks the donation failed when Braintree refuses the sale', async () => {
            const response = await callFunction<unknown, unknown>({
                functionName: 'donateVenmo',
                data: {
                    amount: 21,
                    paymentMethodNonce: NONCES.consumed,
                    deviceData: '{}',
                },
            });
            expect(response.status).toBe(400);

            const failed = (await listFirestoreDocs('donations')).filter(
                (d) => d.data['status'] === 'failed' && d.data['amount'] === 21
            );
            expect(failed).toHaveLength(1);
        });
    });

    describe('enrollMedic', () => {
        const CLASS_ID = `${RUN_TAG}-medic`;
        const DECLINE_CLASS_ID = `${RUN_TAG}-medic-decline`;

        beforeAll(async () => {
            // A class priced in the sandbox decline range, since the charge
            // amount comes from the class, not the request.
            await setFirestoreDoc('medic_classes', DECLINE_CLASS_ID, {
                name: 'Sandbox Declined Medic Class',
                status: 'published',
                cost: DECLINE_AMOUNT,
                enrolledCount: 0,
                maxStudents: 20,
                location: 'Test Field',
                date: '2027-03-01',
                time: '9am',
            });
            await setFirestoreDoc('medic_classes', CLASS_ID, {
                name: 'Sandbox Wilderness First Aid',
                status: 'published',
                cost: AMOUNTS.medicClass,
                enrolledCount: 0,
                maxStudents: 20,
                location: 'Test Field',
                date: '2027-03-01',
                time: '9am',
            });
        });

        it('charges the class cost and records the enrollment', async () => {
            const response = await callFunction<
                unknown,
                { success: true; enrollmentId: string; transactionId: string }
            >({
                functionName: 'enrollMedic',
                data: {
                    classId: CLASS_ID,
                    studentName: 'Sandbox Medic',
                    studentEmail: 'sandbox-medic@test.com',
                    paymentMethodNonce: NONCES.card,
                    deviceData: '{}',
                    paymentMethodType: 'CreditCard',
                },
            });
            await expectSaleAccepted(
                response,
                'enrollMedic',
                AMOUNTS.medicClass
            );

            const txn = await findTransaction(response.data!.transactionId);
            expect(txn.amount).toBe(AMOUNTS.medicClass.toFixed(2));
            expect(txn.status).toBe(SUBMITTED);
            expect(txn.customFields).toEqual({
                purpose: EXPECTED_PURPOSE.enrollMedic,
                note: 'medic_class',
            });

            const enrollment = await getFirestoreDoc(
                'medic_enrollments',
                response.data!.enrollmentId
            );
            expect(enrollment).toMatchObject({
                status: 'enrolled',
                transactionId: response.data!.transactionId,
            });
        });

        it('returns 400 for a declined card and does not enroll', async () => {
            const before = await listFirestoreDocs('medic_enrollments');
            const response = await callFunction<unknown, unknown>({
                functionName: 'enrollMedic',
                data: {
                    classId: DECLINE_CLASS_ID,
                    studentName: 'Declined Medic',
                    studentEmail: 'declined-medic@test.com',
                    paymentMethodNonce: NONCES.card,
                    deviceData: '{}',
                    paymentMethodType: 'CreditCard',
                },
            });
            expect(response.status).toBe(400);

            const after = await listFirestoreDocs('medic_enrollments');
            expect(after).toHaveLength(before.length);
            const failedPayments = (await listFirestoreDocs('payments')).filter(
                (d) =>
                    d.data['payerEmail'] === 'declined-medic@test.com' &&
                    d.data['status'] === 'failed'
            );
            expect(failedPayments).toHaveLength(1);
            expect(failedPayments[0].data['refusal']).toEqual(
                processorDecline(DECLINE_AMOUNT)
            );
        });
    });
});

describeSandbox('Braintree sandbox: enroll (paid path)', () => {
    const SEMESTER_ID = `${RUN_TAG}-semester`;
    let user: TestUser;

    beforeAll(async () => {
        await clearAuthEmulator();
        user = await createTestUser(
            'sandbox-enroller@test.com',
            'testpassword123'
        );
    });

    afterAll(async () => {
        await clearAuthEmulator();
    });

    async function enrollInClass(classId: string, cost: number) {
        const future = new Date();
        future.setFullYear(future.getFullYear() + 1);
        const past = new Date();
        past.setFullYear(past.getFullYear() - 1);
        await setFirestoreDoc(`semesters/${SEMESTER_ID}/classes`, classId, {
            name: `Sandbox class ${classId}`,
            description: 'Sandbox class',
            live: true,
            cost,
            location: 'Room A',
            weekday: 'Monday',
            daily_times: '9:00 AM - 12:00 PM',
            class_type: 'Standard',
            grade_range_start: 1,
            grade_range_end: 5,
            thumbnailUrl: '',
            paused_for_enrollment: false,
            for_information_only: false,
            max_student_size: 12,
            min_student_size: 1,
            instructors: [],
            students: [],
            start: new FirestoreTimestamp(past),
            end: new FirestoreTimestamp(future),
            registration_end_date: new FirestoreTimestamp(future),
        });

        return callFunction<unknown, { success: boolean; finalCost: number }>({
            functionName: 'enroll',
            idToken: user.idToken,
            data: {
                selectedClasses: [{ id: classId, semesterId: SEMESTER_ID }],
                student: studentForm(),
                releaseSignatures: [],
                discountCodes: [],
                userCostsToSelectedClassIds: {},
                additionalOptionIdsByClassId: {},
                paymentMethod: { nonce: NONCES.card, deviceData: '{}' },
            },
        });
    }

    async function enrollmentsFor(classId: string) {
        return (await listFirestoreDocs('enrollment')).filter((d) =>
            (d.data['classes'] as Array<{ id: string }> | undefined)?.some(
                (c) => c.id === classId
            )
        );
    }

    it('charges the class cost and records the transaction on the enrollment', async () => {
        const classId = `${RUN_TAG}-paid`;
        const response = await enrollInClass(classId, AMOUNTS.paidClass);
        await expectSaleAccepted(response, 'enroll', AMOUNTS.paidClass);
        expect(response.data!.finalCost).toBe(AMOUNTS.paidClass);

        const enrolled = (await enrollmentsFor(classId)).find(
            (d) => d.data['status'] === 'enrolled'
        );
        const transactionId = enrolled?.data['transactionId'] as string;
        expect(transactionId).toBeTruthy();

        const txn = await findTransaction(transactionId);
        expect(txn.amount).toBe(AMOUNTS.paidClass.toFixed(2));
        expect(txn.status).toBe(SUBMITTED);
        expect(txn.customer.email).toBe(studentForm().contactEmail);
        expect(txn.customFields).toEqual({ purpose: EXPECTED_PURPOSE.enroll });
    });

    it('reports a decline without enrolling and records a failed enrollment', async () => {
        const classId = `${RUN_TAG}-declined`;
        const response = await enrollInClass(classId, DECLINE_AMOUNT);

        // enroll answers a decline with 200 + success:false, unlike the
        // payment endpoints' 400.
        expect(response.status).toBe(200);
        expect(response.data!.success).toBe(false);

        const records = await enrollmentsFor(classId);
        const statuses = records.map((d) => d.data['status']);
        expect(statuses).toContain('failed');
        expect(statuses).not.toContain('enrolled');
        const failed = records.find((d) => d.data['status'] === 'failed');
        expect(failed?.data['refusal']).toEqual(
            processorDecline(DECLINE_AMOUNT)
        );
        expect(response.data).toEqual({ success: false, errors: [] });
    });
});

/** The sandbox declines $2000-$2999 with the amount as the response code. */
function processorDecline(amount: number) {
    return {
        status: 'processor_declined',
        processorResponseCode: String(amount),
        processorResponseText: expect.any(String),
    };
}

describeSandbox('Braintree sandbox: one checkout for several children', () => {
    const SEMESTER_ID = `${RUN_TAG}-checkout`;
    let parent: TestUser;
    let admin: TestUser;
    let fern: string;
    let wren: string;

    const inDays = (days: number) =>
        new FirestoreTimestamp(new Date(Date.now() + days * 86_400_000));
    const seedClass = (id: string, cost: number) =>
        setFirestoreDoc(`semesters/${SEMESTER_ID}/classes`, id, {
            name: id,
            live: true,
            cost,
            class_type: 'Standard',
            max_student_size: 10,
            students: [],
            instructors: [],
            start: inDays(10),
            end: inDays(40),
            registration_end_date: inDays(9),
        });
    const taking = (childId: string, id: string) => ({
        childId,
        classes: [{ id, semesterId: SEMESTER_ID, optionIds: [] }],
    });
    const enrollmentOf = async (childId: string) => {
        const found = (await listFirestoreDocs('enrollment')).find(
            ({ data }) => data['studentId'] === childId
        );
        return { id: found?.id ?? '', ...found?.data } as {
            id: string;
            [field: string]: unknown;
        };
    };
    const revoke = (enrollmentId: string) =>
        callFunction<unknown, unknown>({
            functionName: 'revokeEnrollment',
            idToken: admin.idToken,
            data: { enrollmentId },
        });

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        await setFirestoreDoc('config', 'newEnrollment', { isOpen: true });
        parent = await createTestUser('checkout@test.com', 'testpassword123');
        admin = await createTestUser('admin@test.com', 'testpassword123');
        await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
        [fern, wren] = await setUpReadyFamily(parent, ['Fern', 'Wren']);
    });

    it('charges once for both, and refunds one without touching the other', async () => {
        const first = AMOUNTS.checkoutFirstChild;
        const second = AMOUNTS.checkoutSecondChild;
        const total = Math.round((first + second) * 100) / 100;
        const checkoutId = `${RUN_TAG}-both`;
        await seedClass('first', first);
        await seedClass('second', second);
        const response = await callFunction<unknown, unknown>({
            functionName: 'checkout',
            idToken: parent.idToken,
            data: {
                checkoutId,
                children: [taking(fern, 'first'), taking(wren, 'second')],
                discountCodes: [],
                expectedTotal: total,
                paymentMethod: { nonce: NONCES.card, deviceData: '{}' },
            },
        });
        expect(response.data).toMatchObject({ enrolled: { total } });

        const ofWren = await enrollmentOf(wren);
        const transactionId = String(ofWren['transactionId']);
        expect((await enrollmentOf(fern))['transactionId']).toBe(transactionId);
        const sale = await findTransaction(transactionId);
        expect(sale.amount).toBe(total.toFixed(2));
        expect(sale.orderId).toBe(checkoutId);
        expect(sale.customFields).toEqual({ purpose: EXPECTED_PURPOSE.enroll });

        // Before it settles, the only choice Braintree gives is all or nothing.
        expect((await revoke(ofWren.id)).data).toEqual({
            refused: { reason: 'notSettled', isPaymentShared: true },
        });
        expect((await findTransaction(transactionId)).status).toBe(SUBMITTED);
        expect((await enrollmentOf(wren))['status']).toBe('enrolled');

        await sandboxGateway().testing.settle(transactionId);
        expect((await revoke(ofWren.id)).status).toBe(200);
        const settled = await findTransaction(transactionId);
        const refunds = await Promise.all(
            (settled.refundIds ?? []).map(findTransaction)
        );
        expect(refunds.map(({ amount }) => amount)).toEqual([
            second.toFixed(2),
        ]);
        expect((await enrollmentOf(fern))['status']).toBe('enrolled');
    });

    it('finds a payment whose answer was lost, instead of charging again', async () => {
        const total = AMOUNTS.lostCheckout;
        const checkoutId = `${RUN_TAG}-lost`;
        await seedClass('lost', total);
        const { transaction } = await sandboxGateway().transaction.sale({
            amount: total.toFixed(2),
            paymentMethodNonce: NONCES.card,
            orderId: checkoutId,
            options: { submitForSettlement: true },
        });
        await waitUntilFound(checkoutId);
        const startedAt = new Date(Date.now() - 600_000).toISOString();
        const family = `families/${parent.uid}`;
        await setFirestoreDoc(`${family}/checkouts`, checkoutId, {
            startedAt,
            total,
            email: 'checkout@test.com',
            contactEmail: 'robin@test.com',
            children: [
                {
                    ...taking(fern, 'lost'),
                    total,
                    originalTotal: total,
                    discounts: [],
                },
            ],
        });
        await setFirestoreDoc(`${family}/progress`, 'current', {
            ...(await getFirestoreDoc(`${family}/progress`, 'current')),
            paying: { checkoutId, startedAt },
        });

        const response = await callFunction<unknown, unknown>({
            functionName: 'checkout',
            idToken: parent.idToken,
            data: {
                checkoutId,
                children: [taking(fern, 'lost')],
                discountCodes: [],
                expectedTotal: total,
                paymentMethod: { nonce: NONCES.card, deviceData: '{}' },
            },
        });
        expect(response.data).toMatchObject({ enrolled: { total } });
        expect((await enrollmentOf(fern))['transactionId']).toBe(
            transaction.id
        );
    });
});

async function expectDeclinedPayment(
    functionName: 'payment' | 'donate',
    data: Record<string, unknown>,
    refusal: Record<string, unknown> | undefined
) {
    const response = await callFunction<unknown, unknown>({
        functionName,
        data,
    });
    expect(response.status).toBe(400);
    const body = response.raw as FailureBody;
    expect(body.success).toBe(false);
    expect(body.message).toBe('Unable to process payment. Please try again.');
    if (refusal) {
        // A refused transaction has no validation errors to show.
        expect(body.errors).toEqual([]);
    }

    const payerEmail = (data['payerEmail'] ?? data['donorEmail']) as string;
    const failed = (await listFirestoreDocs('payments')).filter(
        (d) =>
            d.data['payerEmail'] === payerEmail &&
            d.data['amount'] === data['amount'] &&
            d.data['status'] === 'failed'
    );
    expect(failed).toHaveLength(1);
    expect(failed[0].data['refusal']).toEqual(refusal);
}
