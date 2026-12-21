import { SystemPaymentCategory } from '@sol/payments/domain';
import { AuthUtility, Functions } from '@sol/firebase/functions';
import { Braintree } from '@sol/payments/braintree';
import { StudentForm } from '@sol/student/domain';
import { ClassEnrollmentRepository } from '@sol/classes/enrollment/repository';
import { Transaction, ValidationErrorsCollection } from 'braintree';
import { StudentRepository } from '@sol/student/repository';
import { Semester } from '@sol/firebase/classes/semester';
import {
    _userCanManageStudent,
    _getClasses,
    _calculateEnrollmentCost,
    _doesStudentInfoRequireReview,
    _mapStudentFormToStudentDbEntry,
} from '@sol/firebase/enrollment-functions/shared';
import { Request } from 'firebase-functions/v2/https';
import type * as express from 'express';

export const enroll = Functions.endpoint
    .usingSecrets(...Braintree.SECRET_NAMES)
    .usingStrings(...Braintree.STRING_NAMES)
    .handle<{
        selectedClasses: Array<{
            id: string;
            semesterId: string;
        }>;
        student: StudentForm;
        releaseSignatures: Array<{ name: string; signature: string }>;
        discountCodes: Array<string>;
        paymentMethod?: { nonce: string; deviceData: string };
        userCostsToSelectedClassIds: Record<string, number | undefined>;
        additionalOptionIdsByClassId: { [classId: string]: Array<string> };
        hasConfirmedAccuracy?: boolean;
        expectedTotal?: number;
    }>(async (request, response, secrets, strings) => {
        const user = await AuthUtility.getUserFromRequest(request, response);

        if (!user) {
            // getUserFromRequest already sent a 403.
            return;
        }

        const {
            selectedClasses,
            student,
            discountCodes,
            paymentMethod,
            releaseSignatures,
            userCostsToSelectedClassIds,
            additionalOptionIdsByClassId,
            hasConfirmedAccuracy,
            expectedTotal,
        } = request.body.data;

        if (
            student?.id &&
            !(await _userCanManageStudent(user, student.id, response))
        ) {
            return;
        }

        const updatedStudentDbEntry = Object.assign(
            ...[
                {},
                _mapStudentFormToStudentDbEntry(student),
                ...(hasConfirmedAccuracy
                    ? [
                          {
                              last_reviewed_student_info_timestamp:
                                  new Date().toISOString(),
                          },
                      ]
                    : []),
            ]
        );
        const okay =
            hasConfirmedAccuracy ||
            !('id' in updatedStudentDbEntry) ||
            (await _assertStudentInfoUpToDate(updatedStudentDbEntry.id, {
                request,
                response,
            }));

        if (!okay) {
            response.status(400).send({
                error: 'Student info requires review',
            });
            return;
        }

        // Check class availability
        const allClasses = Object.values(
            await _getClasses(selectedClasses)
        ).flatMap((c) => c);

        const fullClasses = allClasses.filter((c) => c.pausedForEnrollment);
        if (fullClasses.length > 0) {
            response.status(400).send({
                error: 'One or more selected classes are full',
                fullClassIds: fullClasses.map((c) => c.id),
            });
            return;
        }

        // Use shared cost calculation (same logic as calculateBasket)
        const classesWithOptions = selectedClasses.map((c) => ({
            ...c,
            additionalOptionIds: additionalOptionIdsByClassId[c.id] ?? [],
        }));

        const costResult = await _calculateEnrollmentCost({
            selectedClasses: classesWithOptions,
            discountCodes,
            userCostsToClassIds: userCostsToSelectedClassIds,
        });

        if ('error' in costResult) {
            response.status(400).send(costResult);
            return;
        }

        const { finalTotal, discountAmounts } = costResult;

        // Charge-time validation: reject if computed cost doesn't match preview
        if (
            expectedTotal !== undefined &&
            Math.abs(finalTotal - expectedTotal) > 0.01
        ) {
            response.status(409).send({
                error: 'Price changed since preview. Please review the updated cost.',
                expectedTotal,
                computedTotal: finalTotal,
            });
            return;
        }

        const enrollmentRecord = {
            userId: user.uid,
            studentName: `${student.firstName} ${student.lastName}`,
            contactEmail: student.contactEmail,
            finalCost: finalTotal,
            discountIds: discountCodes,
            discounts: discountAmounts.map((da) => ({
                description: da.code,
                amount: da.amount,
            })),
            classes: selectedClasses.map((c) => ({
                id: c.id,
                semesterId: c.semesterId,
            })),
            additionalOptionIdsByClassId,
        };

        const studentEnrollmentId = await ClassEnrollmentRepository.create({
            ...enrollmentRecord,
            status: 'pending',
        });

        const braintree = new Braintree(secrets, strings);

        let success: boolean;
        let transaction: Transaction | undefined;
        let errors: ValidationErrorsCollection | undefined;
        if (finalTotal > 0) {
            const {
                success: transactionSuccess,
                transaction: theTransaction,
                errors: transactionErrors,
            } = paymentMethod
                ? await braintree.transact({
                      amount: finalTotal,
                      nonce: paymentMethod.nonce,
                      customer: { email: enrollmentRecord.contactEmail },
                      deviceData: paymentMethod.deviceData,
                      customFields: {
                          purpose: SystemPaymentCategory.Tuition,
                      },
                  })
                : {
                      success: false,
                      transaction: undefined,
                      errors: undefined,
                  };
            success = transactionSuccess;
            transaction = theTransaction;
            errors = transactionErrors;
        } else {
            success = true;
        }

        if (success) {
            const studentRef = await ('id' in updatedStudentDbEntry
                ? StudentRepository.update(updatedStudentDbEntry)
                : StudentRepository.create(updatedStudentDbEntry));

            await ClassEnrollmentRepository.create({
                ...enrollmentRecord,
                relatedId: studentEnrollmentId,
                studentId: studentRef.id,
                transactionId: transaction?.id ?? '',
                releaseSignatures,
                status: 'enrolled',
            });

            const enrollmentResults = await Promise.allSettled(
                allClasses.map(async (c) => {
                    await Semester.of(c.semesterId).classes.addStudentToClass(
                        studentRef.id,
                        c.id,
                        additionalOptionIdsByClassId[c.id] ?? []
                    );
                    return c.id;
                })
            );

            const failedClasses = enrollmentResults
                .filter(
                    (r): r is PromiseRejectedResult => r.status === 'rejected'
                )
                .map((r) => r.reason?.message ?? 'Unknown error');

            if (failedClasses.length > 0) {
                console.error(
                    'Some class enrollments failed after payment:',
                    failedClasses
                );
            }

            response.send({
                success,
                email: student.contactEmail,
                finalCost: finalTotal,
                ...(failedClasses.length > 0 ? { failedClasses } : {}),
            });
        } else {
            await ClassEnrollmentRepository.create({
                ...enrollmentRecord,
                relatedId: studentEnrollmentId,
                failures: errors?.deepErrors().map((e) => e.message) ?? [],
                releaseSignatures,
                status: 'failed',
            });
            response.send({ success, errors: errors?.deepErrors() ?? [] });
        }
    });

async function _assertStudentInfoUpToDate(
    studentId: string,
    userContext: {
        request: Request;
        response: express.Response;
    }
) {
    const isOutOfDate = await _doesStudentInfoRequireReview(
        studentId,
        userContext
    );
    return !isOutOfDate;
}
