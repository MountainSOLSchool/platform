import type { ClassEnrollmentDbo } from '@sol/classes/enrollment/repository';
import { DatabaseUtility } from '@sol/firebase/database';
import type { PaymentRefusal } from '@sol/payments/domain';
import { FamilyRepository } from '@sol/student/family';
import type {
    CheckDue,
    CheckoutPrice,
    CheckoutRefusal,
    CheckoutResponse,
    PriceCheckoutRequest,
    PriceCheckoutResponse,
} from '@sol/ts/firebase/api-types';
import { ClassRosters, type TakenClass } from './class-rosters';

type Unavailable = Extract<
    CheckoutRefusal,
    { reason: 'classesUnavailable' }
>['classes'];

/** A class filled up or closed between choosing it and paying. */
export class ClassesUnavailableError extends Error {
    constructor(readonly classes: Unavailable) {
        super('Classes unavailable');
    }
}

interface PlannedChild extends CheckoutPrice {
    childId: string;
    classes: Array<TakenClass & { amount?: number }>;
}

/** `families/{uid}/checkouts/{id}`: written before anything is charged. */
interface StoredCheckout {
    startedAt: string;
    total: number;
    /** Where confirmations go: the account's, if it has one. */
    email: string;
    contactEmail: string;
    children: Array<PlannedChild>;
    transactionId?: string;
    /** They're sending a check, so nothing was charged. */
    check?: CheckDue;
    /** Missing while it's being paid. */
    answer?: CheckoutResponse;
    /** Why Braintree refused it. For staff; `answer` is what's sent back. */
    refusal?: PaymentRefusal;
}

type Start =
    | { status: 'ready'; email: string }
    | { status: 'answered'; answer: CheckoutResponse }
    /** An earlier one never finished, long enough ago to go and look. */
    | { status: 'stuck'; checkoutId: string }
    | { status: 'notTheirs' };

/** Longer than a function can run, and for Braintree to list a new sale. */
const STUCK_AFTER_MS = 90_000;

export class CheckoutRepository {
    /** Checks everything and takes the family's one place in line to pay. */
    static async begin(
        { uid, email: accountEmail }: { uid: string; email?: string },
        studentIds: Array<string>,
        {
            checkoutId,
            expectedTotal,
            isByCheck,
            order,
            price,
        }: {
            checkoutId: string;
            expectedTotal: unknown;
            isByCheck: boolean;
            order: PriceCheckoutRequest;
            price: PriceCheckoutResponse;
        }
    ): Promise<Start> {
        const answered = (refusal: CheckoutRefusal): Start => ({
            status: 'answered',
            answer: { refused: refusal },
        });
        return await this.database.runTransaction(async (transaction) => {
            const [family, earlier] = await Promise.all([
                FamilyRepository.open(transaction, uid, studentIds),
                transaction.get(this.checkoutRef(uid, checkoutId)),
            ]);
            const childIds = order.children.map(({ childId }) => childId);
            if (!family.has(childIds)) return { status: 'notTheirs' };

            const { answer } = (earlier.data() ??
                {}) as Partial<StoredCheckout>;
            if (answer) return { status: 'answered', answer };
            if (family.paying) {
                const { startedAt } = family.paying;
                const isStuck =
                    Date.now() - Date.parse(startedAt) > STUCK_AFTER_MS;
                return isStuck
                    ? { status: 'stuck', checkoutId: family.paying.checkoutId }
                    : answered({ reason: 'inProgress' });
            }

            const children = order.children.map((child, index) => ({
                ...child,
                ...price.children[index],
            }));
            const rosters = await ClassRosters.read(transaction, children);
            const already = rosters.findAlreadyEnrolled();
            if (already)
                return answered({ reason: 'alreadyEnrolled', ...already });
            const unavailable = rosters.findUnavailable();
            if (unavailable.length > 0) {
                return answered({
                    reason: 'classesUnavailable',
                    classes: unavailable,
                });
            }
            if (!family.isComplete(childIds) || !family.isReviewed(childIds)) {
                return answered({ reason: 'detailsMissing' });
            }
            const isSigned = children.every((child) =>
                family.isSignedFor(child.childId, semestersOf(child))
            );
            if (!isSigned) {
                return answered({ reason: 'notSigned' });
            }
            // A card must never turn into a check they didn't agree to send, nor
            // the other way around.
            if (price.total !== expectedTotal || !!price.check !== isByCheck) {
                return answered({ reason: 'priceChanged' });
            }

            const contactEmail = family.contactEmail ?? '';
            const email = accountEmail || contactEmail;
            const startedAt = new Date().toISOString();
            const stored: StoredCheckout = {
                startedAt,
                total: price.total,
                email,
                contactEmail,
                children,
                ...(price.check && {
                    check: {
                        payTo: price.check.payTo,
                        mailTo: price.check.mailTo,
                        dueOn: price.check.dueOn,
                    },
                }),
            };
            transaction.set(this.checkoutRef(uid, checkoutId), stored);
            family.startPaying({ checkoutId, startedAt });
            return { status: 'ready', email };
        });
    }

    /** Students, rosters and enrollments: all of it, or an error and none. */
    static async complete(
        uid: string,
        studentIds: Array<string>,
        checkoutId: string,
        transactionId = ''
    ): Promise<{ total: number; email: string; check?: CheckDue }> {
        return await this.database.runTransaction(async (transaction) => {
            const [family, snapshot] = await Promise.all([
                FamilyRepository.open(transaction, uid, studentIds),
                transaction.get(this.checkoutRef(uid, checkoutId)),
            ]);
            const { total, email, contactEmail, children, check, answer } =
                snapshot.data() as StoredCheckout;
            if (answer) throw new Error('This checkout has been answered');
            const rosters = await ClassRosters.read(transaction, children);
            const unavailable = rosters.findUnavailable();
            if (unavailable.length > 0) {
                throw new ClassesUnavailableError(unavailable);
            }

            const names = family.enroll(
                Object.fromEntries(
                    children.map((child) => [child.childId, semestersOf(child)])
                )
            );
            rosters.addEveryone();
            const timestamp = new Date();
            for (const child of children) {
                const applied = child.discounts.filter(
                    ({ amount }) => amount > 0
                );
                const enrollment: ClassEnrollmentDbo = {
                    userId: uid,
                    studentId: child.childId,
                    studentName: names[child.childId],
                    contactEmail,
                    finalCost: child.total,
                    discountIds: applied.map(({ code }) => code),
                    sharedDiscountIds: applied
                        .filter(({ isShared }) => isShared)
                        .map(({ code }) => code),
                    discounts: applied.map(({ code, amount }) => ({
                        description: code,
                        amount,
                    })),
                    classes: child.classes.map(({ id, semesterId }) => ({
                        id,
                        semesterId,
                    })),
                    additionalOptionIdsByClassId: Object.fromEntries(
                        child.classes.map(({ id, optionIds }) => [
                            id,
                            optionIds,
                        ])
                    ),
                    userCostsToClassIds: Object.fromEntries(
                        child.classes.flatMap(({ id, amount }) =>
                            amount === undefined ? [] : [[id, amount]]
                        )
                    ),
                    transactionId: child.total > 0 ? transactionId : '',
                    checkoutId,
                    ...(check &&
                        child.total > 0 && { check: { dueOn: check.dueOn } }),
                    status: 'enrolled',
                };
                transaction.create(
                    this.database.collection('enrollment').doc(),
                    { ...enrollment, timestamp }
                );
            }
            const enrolled = { total, email, ...(check && { check }) };
            transaction.update(snapshot.ref, {
                transactionId,
                answer: { enrolled },
            });
            return enrolled;
        });
    }

    static async getEnrolled(uid: string, checkoutId: string) {
        const { answer } = ((
            await this.checkoutRef(uid, checkoutId).get()
        ).data() ?? {}) as Partial<StoredCheckout>;
        return answer && 'enrolled' in answer ? answer.enrolled : undefined;
    }

    static async refuse(
        uid: string,
        checkoutId: string,
        answer: CheckoutResponse,
        refusal?: PaymentRefusal
    ): Promise<void> {
        const batch = this.database.batch();
        batch.update(this.checkoutRef(uid, checkoutId), {
            answer,
            ...(refusal && { refusal }),
        });
        FamilyRepository.stopPaying(batch, uid);
        await batch.commit();
    }

    /** It was never paid, so the same checkout can start over. */
    static async forget(uid: string, checkoutId: string): Promise<void> {
        const batch = this.database.batch();
        batch.delete(this.checkoutRef(uid, checkoutId));
        FamilyRepository.stopPaying(batch, uid);
        await batch.commit();
    }

    private static checkoutRef(uid: string, checkoutId: string) {
        return this.database.doc(`families/${uid}/checkouts/${checkoutId}`);
    }

    private static get database() {
        return DatabaseUtility.getDatabase();
    }
}

const semestersOf = ({
    classes,
}: Pick<PlannedChild, 'classes'>): Array<string> => [
    ...new Set(classes.map(({ semesterId }) => semesterId)),
];
