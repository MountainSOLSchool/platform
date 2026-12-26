import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FAMILY,
    FirestoreTimestamp,
    listFirestoreDocs,
    seedFamily,
    setFirestoreDoc,
    studentForm,
} from '../utils';
import type { TestUser } from '../utils';

/**
 * A refused payment saves Braintree's reason on the failed record for staff,
 * and the payer only ever sees the generic message.
 */

const REFUSALS = [
    {
        name: 'fraud rejection',
        nonce: 'fake-gateway-rejected-fraud-nonce',
        refusal: {
            status: 'gateway_rejected',
            gatewayRejectionReason: 'fraud',
        },
    },
    {
        name: 'processor decline',
        nonce: 'fake-processor-declined-visa-nonce',
        refusal: {
            status: 'processor_declined',
            processorResponseCode: '2000',
            processorResponseText: 'Do Not Honor',
        },
    },
];

const NEW_CLASS_ID = 'refusal-class';
const MEDIC_CLASS_ID = 'refusal-medic-class';

const GENERIC_PAYMENT_FAILURE = {
    success: false,
    errors: [],
    message: 'Unable to process payment. Please try again.',
};

interface EndpointCase {
    functionName: string;
    collection: 'payments' | 'donations' | 'enrollment';
    data: (nonce: string) => Record<string, unknown>;
    signedIn?: boolean;
    status: number;
    body: Record<string, unknown>;
}

const ENDPOINTS: EndpointCase[] = [
    {
        functionName: 'payment',
        collection: 'payments',
        data: (nonce) => ({
            amount: 25,
            paymentMethodNonce: nonce,
            deviceData: '{}',
            paymentMethodType: 'CreditCard',
            payerName: 'Test Payer',
            payerEmail: 'payer@test.com',
            payerAddress: '123 Test St',
            purpose: 'Field trip',
            categoryId: 'outfitter',
        }),
        status: 400,
        body: GENERIC_PAYMENT_FAILURE,
    },
    {
        functionName: 'donate',
        collection: 'payments',
        data: (nonce) => ({
            amount: 25,
            paymentMethodNonce: nonce,
            deviceData: '{}',
            paymentMethodType: 'CreditCard',
            donorName: 'Test Donor',
            donorEmail: 'donor@test.com',
        }),
        status: 400,
        body: GENERIC_PAYMENT_FAILURE,
    },
    {
        functionName: 'donateVenmo',
        collection: 'donations',
        data: (nonce) => ({
            amount: 25,
            paymentMethodNonce: nonce,
            deviceData: '{}',
        }),
        status: 400,
        body: {
            success: false,
            errors: [],
            message: 'Unable to process donation. Please try again.',
        },
    },
    {
        functionName: 'enrollMedic',
        collection: 'payments',
        data: (nonce) => ({
            classId: MEDIC_CLASS_ID,
            studentName: 'Test Medic',
            studentEmail: 'medic@test.com',
            paymentMethodNonce: nonce,
            deviceData: '{}',
            paymentMethodType: 'CreditCard',
        }),
        status: 400,
        body: {
            success: false,
            error: 'Unable to process payment. Please try again.',
        },
    },
    {
        functionName: 'enroll',
        collection: 'enrollment',
        signedIn: true,
        data: (nonce) => ({
            selectedClasses: [
                { id: NEW_CLASS_ID, semesterId: FAMILY.semesterId },
            ],
            student: studentForm(),
            releaseSignatures: [],
            discountCodes: [],
            userCostsToSelectedClassIds: {},
            additionalOptionIdsByClassId: {},
            paymentMethod: { nonce, deviceData: '{}' },
        }),
        status: 200,
        body: { data: { success: false, errors: [] } },
    },
    {
        functionName: 'enrollAddendum',
        collection: 'enrollment',
        signedIn: true,
        data: (nonce) => ({
            originalEnrollmentId: FAMILY.enrollmentId,
            newClasses: [{ id: NEW_CLASS_ID, semesterId: FAMILY.semesterId }],
            student: { ...studentForm(), id: FAMILY.studentId },
            discountCodes: [],
            userCostsToSelectedClassIds: {},
            newAdditionalOptionIdsByClassId: {},
            paymentMethod: { nonce, deviceData: '{}' },
        }),
        status: 200,
        body: { data: { success: false, errors: [] } },
    },
];

describe('Refused payments', () => {
    let parent: TestUser;

    beforeAll(async () => {
        await clearAuthEmulator();
        parent = await createTestUser('parent@test.com', 'testpassword123');
    });

    beforeEach(async () => {
        await clearFirestoreEmulator();
        await seedFamily(parent);
        const nextYear = new FirestoreTimestamp(
            new Date(Date.now() + 365 * 86_400_000)
        );
        await setFirestoreDoc(
            `semesters/${FAMILY.semesterId}/classes`,
            NEW_CLASS_ID,
            {
                name: 'Refusal Class',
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
        await setFirestoreDoc('medic_classes', MEDIC_CLASS_ID, {
            name: 'Refusal Medic Class',
            status: 'published',
            cost: 100,
            enrolledCount: 0,
            maxStudents: 20,
        });
    });

    afterAll(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
    });

    describe.each(ENDPOINTS)('$functionName', (endpoint) => {
        it.each(REFUSALS)(
            'saves the reason for a $name but does not return it',
            async ({ nonce, refusal }) => {
                const response = await callFunction<unknown, unknown>({
                    functionName: endpoint.functionName,
                    data: endpoint.data(nonce),
                    idToken: endpoint.signedIn ? parent.idToken : undefined,
                });

                // The whole body, so nothing about the refusal can slip in.
                expect(response.raw).toEqual(endpoint.body);
                expect(response.status).toBe(endpoint.status);

                const failed = (
                    await listFirestoreDocs(endpoint.collection)
                ).filter((d) => d.data['status'] === 'failed');
                expect(failed).toHaveLength(1);
                expect(failed[0].data['refusal']).toEqual(refusal);
            }
        );
    });

    it("doesn't charge for a medic class at a price nobody was shown", async () => {
        const before = (await listFirestoreDocs('payments')).length;
        const response = await callFunction<unknown, unknown>({
            functionName: 'enrollMedic',
            data: {
                classId: MEDIC_CLASS_ID,
                studentName: 'Test Medic',
                studentEmail: 'medic-price@test.com',
                paymentMethodNonce: 'fake-apple-pay-visa-nonce',
                deviceData: '{}',
                paymentMethodType: 'ApplePayCard',
                expectedCost: 90,
            },
        });
        expect(response.data).toMatchObject({
            success: false,
            priceChanged: true,
        });
        expect(await listFirestoreDocs('payments')).toHaveLength(before);
    });
});
