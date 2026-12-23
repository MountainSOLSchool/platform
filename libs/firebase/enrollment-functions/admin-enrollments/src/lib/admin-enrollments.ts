import { Functions, Role } from '@sol/firebase/functions';
import { ClassEnrollmentRepository } from '@sol/classes/enrollment/repository';
import { _getClassTitles } from '@sol/firebase/enrollment-functions/shared';
import { SemesterEnrollment } from '@sol/classes/domain';

export const adminEnrollments = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle(async (request, response) => {
        const enrollments =
            await ClassEnrollmentRepository.getCurrentSemesterEnrollments();

        const classNamesById = await _getClassTitles(
            enrollments.flatMap(classRefsOf)
        );

        const enriched = enrollments.map((enrollment) => ({
            ...enrollment,
            classNames: classRefsOf(enrollment).map(
                ({ id }) => classNamesById.get(id) ?? id
            ),
            paidTogetherWith: sharingPaymentWith(enrollment, enrollments).map(
                ({ studentName }) => studentName
            ),
        }));

        response.send(enriched);
    });

/**
 * The same rule as `ClassEnrollmentRepository.isPaymentShared`, plus one check
 * for several children.
 */
const sharingPaymentWith = (
    { id, checkoutId, transactionId, check }: SemesterEnrollment,
    enrollments: Array<SemesterEnrollment>
) =>
    checkoutId && (transactionId || check)
        ? enrollments.filter(
              (other) =>
                  other.id !== id &&
                  other.checkoutId === checkoutId &&
                  other.transactionId === transactionId
          )
        : [];

function classRefsOf(
    enrollment: SemesterEnrollment
): Array<{ id: string; semesterId: string }> {
    // The repository always sets a `classes` key (value undefined for legacy
    // records), so check the value rather than key presence, and fall back to
    // the deprecated `classIds` array.
    const classes = (
        enrollment as { classes?: Array<{ id: string; semesterId: string }> }
    ).classes;
    if (classes?.length) {
        return classes;
    }
    const classIds = (enrollment as { classIds?: Array<string> }).classIds;
    return (classIds ?? []).map((id) => ({ id, semesterId: '' }));
}
