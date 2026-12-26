import { Functions } from '@sol/firebase/functions';
import { Braintree } from '@sol/payments/braintree';
import { DatabaseUtility } from '@sol/firebase/database';
import {
    type DocumentData,
    type DocumentReference,
    FieldValue,
} from 'firebase-admin/firestore';
import type {
    MedicEnrollRequest,
    MedicEnrollResponse,
} from '@sol/ts/firebase/api-types';
import { MedicPaymentHandler } from '@sol/firebase/payments';

type Spot =
    | { status: 'held'; classData: DocumentData }
    | { status: 'notFound' }
    | { status: 'notAvailable' }
    | { status: 'full' }
    | { status: 'priceChanged' };

/** Takes the spot before charging, so two people can't pay for the last one. */
const holdSpot = (
    classRef: DocumentReference,
    expectedCost: number | undefined
): Promise<Spot> =>
    classRef.firestore.runTransaction(async (transaction): Promise<Spot> => {
        const classData = (await transaction.get(classRef)).data();
        if (!classData) return { status: 'notFound' };
        if (classData.status !== 'published') return { status: 'notAvailable' };
        if (classData.enrolledCount >= classData.maxStudents) {
            return { status: 'full' };
        }
        if (expectedCost !== undefined && expectedCost !== classData.cost) {
            return { status: 'priceChanged' };
        }
        transaction.update(classRef, {
            enrolledCount: FieldValue.increment(1),
        });
        return { status: 'held', classData };
    });

/** Never throws, so the payer still gets the answer about their payment. */
const releaseSpot = async (classRef: DocumentReference): Promise<void> => {
    try {
        await classRef.update({ enrolledCount: FieldValue.increment(-1) });
    } catch (error) {
        console.error(`Couldn't release a spot in ${classRef.path}:`, error);
    }
};

export const enrollMedic = Functions.endpoint
    .publicAccess('Medic classes are open to people without an account.')
    .takesPayment('enrollMedic', { emailPath: 'studentEmail' })
    .usingSecrets(...Braintree.SECRET_NAMES)
    .usingStrings(...Braintree.STRING_NAMES)
    .handle<MedicEnrollRequest>(async (request, response, secrets, strings) => {
        const data = request.body.data;
        const db = DatabaseUtility.getDatabase();

        const classRef = db.collection('medic_classes').doc(data.classId);
        const spot = await holdSpot(classRef, data.expectedCost);

        if (spot.status === 'notFound') {
            response
                .status(404)
                .send({ success: false, error: 'Class not found' });
            return;
        }

        if (spot.status === 'notAvailable') {
            response.status(400).send({
                success: false,
                error: 'Class is not available for enrollment',
            });
            return;
        }

        if (spot.status === 'full') {
            response.send({
                success: false,
                classFull: true,
                error: "This class is now full. You haven't been charged.",
            } satisfies MedicEnrollResponse);
            return;
        }

        if (spot.status === 'priceChanged') {
            response.send({
                success: false,
                priceChanged: true,
                error: "The price of this class changed. You haven't been charged. Choose the class again to see the new price.",
            } satisfies MedicEnrollResponse);
            return;
        }

        const { classData } = spot;
        let isPaid = false;
        let transactionId: string | undefined;

        try {
            const braintree = new Braintree(secrets, strings);
            const handler = new MedicPaymentHandler(braintree, {
                className: classData.name,
                location: classData.location || '',
                date: classData.date || '',
                time: classData.time || '',
            });

            const paymentResult = await handler.handle({
                amount: classData.cost,
                paymentMethodNonce: data.paymentMethodNonce,
                deviceData: data.deviceData,
                paymentMethodType: data.paymentMethodType,
                payerName: data.studentName,
                payerEmail: data.studentEmail,
            });

            if (!paymentResult.success) {
                await releaseSpot(classRef);
                response.status(400).send({
                    success: false,
                    error: paymentResult.message,
                });
                return;
            }

            isPaid = true;
            transactionId = paymentResult.transactionId;

            const enrollmentDoc = {
                classId: data.classId,
                className: classData.name,
                studentName: data.studentName,
                studentEmail: data.studentEmail,
                transactionId: paymentResult.transactionId,
                amount: classData.cost,
                status: 'enrolled',
                timestamp: FieldValue.serverTimestamp(),
            };

            const enrollmentRef = await db
                .collection('medic_enrollments')
                .add(enrollmentDoc);

            const result: MedicEnrollResponse = {
                success: true,
                enrollmentId: enrollmentRef.id,
                transactionId: paymentResult.transactionId,
            };

            response.send(result);
        } catch (error) {
            console.error('Error processing medic enrollment:', error);
            if (isPaid) {
                console.error(
                    `Medic payment ${transactionId} for ${classRef.path} went through, but its enrollment may not be saved.`
                );
            } else {
                await releaseSpot(classRef);
            }

            if (
                error instanceof Error &&
                error.message.includes('token_issuance')
            ) {
                response.status(503).send({
                    success: false,
                    error: 'Temporary payment processing issue. Please try again.',
                });
            } else {
                response.status(500).send({
                    success: false,
                    error: 'An unexpected error occurred while processing your enrollment.',
                });
            }
        }
    });
