import { Functions, Role } from '@sol/firebase/functions';
import { Braintree } from '@sol/payments/braintree';
import { ClassEnrollmentRepository } from '@sol/classes/enrollment/repository';
import { Semester } from '@sol/firebase/classes/semester';
import type {
    RevokeEnrollmentRequest,
    RevokeEnrollmentResponse,
    RevokeRefusal,
} from '@sol/ts/firebase/api-types';

export const revokeEnrollment = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .usingSecrets(...Braintree.SECRET_NAMES)
    .usingStrings(...Braintree.STRING_NAMES)
    .handle<RevokeEnrollmentRequest>(
        async (request, response, secrets, strings) => {
            const {
                enrollmentId,
                classIdsToRevoke,
                refundAmount,
                isCheckReceived,
                removesAccess,
            } = request.body.data;
            // A 200, because callable errors don't carry details to the page.
            const refuse = (refused: RevokeRefusal) => {
                const answer: RevokeEnrollmentResponse = { refused };
                response.send(answer);
            };

            if (!enrollmentId) {
                response
                    .status(400)
                    .send({ error: 'enrollmentId is required' });
                return;
            }

            const enrollment =
                await ClassEnrollmentRepository.getById(enrollmentId);

            if (!enrollment) {
                response.status(404).send({ error: 'Enrollment not found' });
                return;
            }

            if (enrollment.status !== 'enrolled') {
                response
                    .status(400)
                    .send({ error: 'Enrollment is not in enrolled status' });
                return;
            }

            const allClasses =
                'classes' in enrollment
                    ? enrollment.classes
                    : (enrollment as { classIds: string[] }).classIds.map(
                          (id) => ({ id, semesterId: '' })
                      );

            const classesToRevoke = classIdsToRevoke?.length
                ? allClasses.filter((c) => classIdsToRevoke.includes(c.id))
                : allClasses;

            const isFullRevocation =
                classesToRevoke.length >= allClasses.length;
            const { check } = enrollment;
            const isCheckOwed = !!check && !check.received;
            const effectiveRefundAmount =
                isCheckOwed && isFullRevocation
                    ? enrollment.finalCost
                    : (refundAmount ?? enrollment.finalCost);
            if (!(
                effectiveRefundAmount >= 0 &&
                effectiveRefundAmount <= enrollment.finalCost
            )) {
                response.status(400).send({
                    error: `The refund can be from $0 to $${enrollment.finalCost.toFixed(2)}, what was paid for this student.`,
                });
                return;
            }

            if (!(await ClassEnrollmentRepository.startRefund(enrollmentId))) {
                refuse({ reason: 'underWay' });
                return;
            }

            // Read again, now that nobody else can record its check.
            const current =
                check &&
                (await ClassEnrollmentRepository.getById(enrollmentId));
            if (check && !!current?.check?.received !== isCheckReceived) {
                await ClassEnrollmentRepository.cancelRefund(enrollmentId);
                refuse({ reason: 'checkChanged' });
                return;
            }

            let refunded = false;

            if (enrollment.transactionId && effectiveRefundAmount > 0) {
                // Refunding without an amount gives back the whole payment, which
                // may have paid for a brother or sister too.
                const isShared =
                    await ClassEnrollmentRepository.isPaymentShared(enrollment);
                const isWholePayment =
                    !isShared &&
                    isFullRevocation &&
                    effectiveRefundAmount === enrollment.finalCost;
                const braintree = new Braintree(secrets, strings);
                let result: Awaited<ReturnType<Braintree['refund']>>;
                try {
                    result = await braintree.refund(
                        enrollment.transactionId,
                        isWholePayment ? undefined : effectiveRefundAmount
                    );
                } catch (error) {
                    await ClassEnrollmentRepository.cancelRefund(enrollmentId);
                    throw error;
                }

                if (!result.success) {
                    await ClassEnrollmentRepository.cancelRefund(enrollmentId);
                    const details =
                        result.errors?.deepErrors().map((e) => e.message) ?? [];
                    const isSettlementIssue = details.some((d) =>
                        d.toLowerCase().includes('settled')
                    );
                    refuse(
                        isSettlementIssue
                            ? {
                                  reason: 'notSettled',
                                  isPaymentShared: isShared,
                              }
                            : {
                                  reason: 'refundDeclined',
                                  details: details.join('; '),
                              }
                    );
                    return;
                }

                refunded = true;
            }

            if (enrollment.studentId) {
                await Promise.allSettled(
                    classesToRevoke
                        .filter((c) => c.semesterId)
                        .map((c) =>
                            Semester.of(
                                c.semesterId
                            ).classes.removeStudentFromClass(
                                enrollment.studentId!,
                                c.id,
                                enrollment.additionalOptionIdsByClassId[c.id] ??
                                    []
                            )
                        )
                );
            }

            if (isFullRevocation) {
                await ClassEnrollmentRepository.revoke(
                    enrollmentId,
                    // Staff give back a check themselves. This records it.
                    refunded || check?.received ? effectiveRefundAmount : 0,
                    removesAccess === true ? 'removed' : 'kept'
                );
            } else {
                const remainingClasses = allClasses.filter(
                    (c) => !classIdsToRevoke!.includes(c.id)
                );
                const remainingOptions: Record<string, Array<string>> = {};
                for (const c of remainingClasses) {
                    if (enrollment.additionalOptionIdsByClassId[c.id]) {
                        remainingOptions[c.id] =
                            enrollment.additionalOptionIdsByClassId[c.id];
                    }
                }
                await ClassEnrollmentRepository.revokeClasses(
                    enrollmentId,
                    enrollment,
                    effectiveRefundAmount,
                    {
                        classes: remainingClasses,
                        additionalOptionIdsByClassId: remainingOptions,
                    }
                );
            }

            const result: RevokeEnrollmentResponse = {
                success: true,
                refunded,
                refundAmount: effectiveRefundAmount,
            };
            response.send(result);
        }
    );
