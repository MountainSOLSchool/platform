import {
    CheckRepository,
    isOwed,
    totalOf,
    type CheckEnrollment,
} from '@sol/classes/enrollment/repository';
import {
    _getClassTitles,
    _getContactNames,
} from '@sol/firebase/enrollment-functions/shared';
import { Functions, Role } from '@sol/firebase/functions';
import type {
    FamilyCheck,
    GetChecksResponse,
} from '@sol/ts/firebase/api-types';

export const getChecks = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<void>(async (_request, response) => {
        const [all, instructions] = await Promise.all([
            CheckRepository.getAll(),
            CheckRepository.getSavedInstructions(),
        ]);
        // One cancelled before its check came isn't owed anymore.
        const enrollments = all.filter(
            (enrollment) => isOwed(enrollment) || enrollment.check.received
        );
        const [titles, names] = await Promise.all([
            _getClassTitles(enrollments.flatMap(classesOf)),
            _getContactNames(
                enrollments.flatMap(({ studentId }) => studentId ?? [])
            ),
        ]);
        const byCheck = new Map<string, Array<CheckEnrollment>>();
        for (const enrollment of enrollments) {
            byCheck.set(enrollment.checkoutId, [
                ...(byCheck.get(enrollment.checkoutId) ?? []),
                enrollment,
            ]);
        }
        const answer: GetChecksResponse = {
            checks: [...byCheck.values()]
                .map((children) => describe(children, titles, names))
                .sort((a, b) => a.dueOn.localeCompare(b.dueOn)),
            instructions,
        };
        response.send(answer);
    });

function describe(
    enrollments: Array<CheckEnrollment>,
    titles: Map<string, string>,
    names: Map<string, string>
): FamilyCheck {
    const [first] = enrollments;
    const { dueOn, received, remindedAt } = first.check;
    const costs = enrollments.map(({ finalCost, paidAmount }) => ({
        // `finalCost` goes down when part of a check is given back.
        finalCost: paidAmount ?? finalCost,
    }));
    return {
        checkoutId: first.checkoutId,
        amount: totalOf(costs),
        returned: totalOf(
            enrollments.map(({ refundedAmount = 0 }) => ({
                finalCost: refundedAmount,
            }))
        ),
        enrolledAt: first.timestamp?.toDate().toISOString() ?? '',
        dueOn,
        payerName: names.get(first.studentId ?? '') ?? '',
        email: first.contactEmail,
        children: enrollments.map((enrollment, index) => ({
            name: enrollment.studentName,
            classes: classesOf(enrollment).map(
                ({ id }) => titles.get(id) ?? id
            ),
            amount: costs[index].finalCost,
        })),
        ...(remindedAt && { remindedAt }),
        ...(received && {
            received: {
                on: received.on,
                by: received.by,
                ...(received.number && { number: received.number }),
            },
        }),
    };
}

const classesOf = (enrollment: CheckEnrollment) =>
    'classes' in enrollment ? enrollment.classes : [];
