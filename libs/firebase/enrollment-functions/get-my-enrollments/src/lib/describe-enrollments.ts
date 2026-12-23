import type { SemesterClass } from '@sol/classes/domain';
import type { ClassEnrollmentDbo } from '@sol/classes/enrollment/repository';
import type {
    EnrolledChild,
    EnrolledClass,
    FamilyPayment,
    MyEnrollmentsResponse,
} from '@sol/ts/firebase/api-types';

type Enrollment = ClassEnrollmentDbo & { id: string };

/** `classes` is keyed by semester and class id. Missing ones were deleted. */
export function describeEnrollments(
    enrollments: Array<Enrollment>,
    classes: Map<string, SemesterClass>,
    openSemesterIds: Array<string>
): MyEnrollmentsResponse {
    const newestFirst = [...enrollments].sort((a, b) => paidAt(b) - paidAt(a));
    return {
        children: describeChildren(newestFirst, classes, openSemesterIds),
        payments: describePayments(newestFirst, classes),
        canEnroll: openSemesterIds.length > 0,
    };
}

function describeChildren(
    enrollments: Array<Enrollment>,
    classes: Map<string, SemesterClass>,
    openSemesterIds: Array<string>
): Array<EnrolledChild> {
    const children = new Map<string, EnrolledChild>();
    for (const enrollment of enrollments) {
        const { studentId, studentName, status } = enrollment;
        if (status !== 'enrolled' || !studentId) continue;
        const child = children.get(studentId) ?? {
            id: studentId,
            name: studentName,
            classes: [],
        };
        children.set(studentId, child);
        for (const aClass of classesOf(enrollment, classes)) {
            const extraIds =
                enrollment.additionalOptionIdsByClassId?.[aClass.id] ?? [];
            const known = child.classes.find(
                ({ id, semesterId }) =>
                    id === aClass.id && semesterId === aClass.semesterId
            );
            // Adding extras later repeats the class in an enrollment of its own.
            const extras = [
                ...new Set([
                    ...(known?.extras ?? []),
                    ...(aClass.additionalOptions ?? [])
                        .filter(({ id }) => extraIds.includes(id))
                        .map(({ description }) => description),
                ]),
            ];
            const described: EnrolledClass = {
                id: aClass.id,
                semesterId: aClass.semesterId,
                title: aClass.title,
                weekday: aClass.weekday,
                dailyTimes: aClass.dailyTimes,
                startMs: aClass.startMs,
                endMs: aClass.endMs,
                location: aClass.location,
                extras,
                hasMoreExtras:
                    (aClass.additionalOptions?.length ?? 0) > extras.length,
                ...(openSemesterIds.includes(aClass.semesterId) && {
                    openEnrollmentId:
                        enrollment.originalEnrollmentId ?? enrollment.id,
                }),
            };
            if (known) Object.assign(known, described);
            else child.classes.push(described);
        }
    }
    for (const child of children.values())
        child.classes.sort((a, b) => a.startMs - b.startMs);
    return [...children.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function describePayments(
    enrollments: Array<Enrollment>,
    classes: Map<string, SemesterClass>
): Array<FamilyPayment> {
    const byPayment = new Map<string, Array<Enrollment>>();
    for (const enrollment of enrollments) {
        const key = enrollment.checkoutId ?? enrollment.id;
        byPayment.set(key, [...(byPayment.get(key) ?? []), enrollment]);
    }
    return [...byPayment].map(([id, together]) => {
        const children = together.map((enrollment) => ({
            name: enrollment.studentName ?? '',
            classTitles: classesOf(enrollment, classes).map(
                ({ title }) => title
            ),
            paid: isNeverPaid(enrollment)
                ? 0
                : (enrollment.paidAmount ?? enrollment.finalCost ?? 0),
            refunded: enrollment.refundedAmount ?? 0,
            isCancelled: enrollment.status === 'revoked',
        }));
        return {
            id,
            paidAtMs: paidAt(together[0]),
            // Free for one child and paid for another leaves one without it.
            transactionId:
                together.find(({ transactionId }) => transactionId)
                    ?.transactionId ?? '',
            total: sum(children.map(({ paid }) => paid)),
            saved: sum(
                together.flatMap(({ discounts }) =>
                    (discounts ?? []).map(({ amount }) => amount)
                )
            ),
            refunded: sum(children.map(({ refunded }) => refunded)),
            ...describeCheck(together),
            children,
        };
    });
}

/** Cancelled before its check came, so it's neither paid nor owed. */
const isNeverPaid = ({ status, check }: Enrollment): boolean =>
    status === 'revoked' && !!check && !check.received;

function describeCheck(
    together: Array<Enrollment>
): Pick<FamilyPayment, 'check'> {
    const checks = together.flatMap(({ check }) => check ?? []);
    if (checks.length === 0) return {};
    const receivedOn = checks.find(({ received }) => received)?.received?.on;
    return {
        check: { dueOn: checks[0].dueOn, ...(receivedOn && { receivedOn }) },
    };
}

const classesOf = (
    enrollment: Enrollment,
    classes: Map<string, SemesterClass>
): Array<SemesterClass> =>
    ('classes' in enrollment ? (enrollment.classes ?? []) : []).flatMap(
        ({ id, semesterId }) => classes.get(`${semesterId}/${id}`) ?? []
    );

const paidAt = ({ timestamp }: Enrollment): number =>
    timestamp?.toMillis() ?? 0;

const sum = (amounts: Array<number>): number =>
    Math.round(amounts.reduce((total, amount) => total + amount, 0) * 100) /
    100;
