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
    duplicate: saleAmount(360),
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
