import { DatabaseUtility } from '@sol/firebase/database';
import type {
    CheckAnswer,
    CheckInstructions,
} from '@sol/ts/firebase/api-types';
import {
    FieldValue,
    type QueryDocumentSnapshot,
    type Transaction,
} from 'firebase-admin/firestore';
import type { ClassEnrollmentDbo } from '../models/db/class-enrollment.dbo';
import { isRefundUnderWay } from './class-enrollment-repository';

export type CheckEnrollment = ClassEnrollmentDbo & {
    id: string;
    checkoutId: string;
    check: NonNullable<ClassEnrollmentDbo['check']>;
};

const ALREADY_EXISTS = 6;

/** Checks live on the enrollments they pay for, one per checkout. */
export class CheckRepository {
    static async getAll(): Promise<Array<CheckEnrollment>> {
        const { docs } = await this.enrollments
            .where('check.dueOn', '>', '')
            .get();
        return readChecks(docs);
    }

    static async getByCheckout(
        checkoutId: string
    ): Promise<Array<CheckEnrollment>> {
        const { docs } = await this.ofCheckout(checkoutId).get();
        return readChecks(docs);
    }

    static async receive(
        checkoutId: string,
        amount: number,
        received: { on: string; number?: string; by: string }
    ): Promise<CheckAnswer> {
        return await this.change(checkoutId, (enrollments, update) => {
            const owed = enrollments.filter(isOwed);
            const isAsShown =
                owed.length > 0 &&
                !owed.some(isRefundUnderWay) &&
                cents(totalOf(owed)) === cents(amount);
            if (!isAsShown) return { refused: 'changed' };
            const at = new Date().toISOString();
            for (const { id } of owed) {
                update(id, { 'check.received': { ...received, at } });
            }
            return { isDone: true };
        });
    }

    /** For a mistake, or a check the bank returned. */
    static async undoReceived(
        checkoutId: string,
        by: string
    ): Promise<CheckAnswer> {
        return await this.change(checkoutId, (enrollments, update) => {
            const paid = enrollments.filter(({ check }) => check.received);
            if (paid.length === 0 || paid.some(isRefundUnderWay)) {
                return { refused: 'changed' };
            }
            if (paid.some(({ refundedAmount = 0 }) => refundedAmount > 0)) {
                return { refused: 'moneyReturned' };
            }
            const undoneAt = new Date().toISOString();
            for (const { id, check } of paid) {
                update(id, {
                    'check.received': FieldValue.delete(),
                    'check.undone': FieldValue.arrayUnion({
                        ...check.received,
                        undoneBy: by,
                        undoneAt,
                    }),
                });
            }
            return { isDone: true };
        });
    }

    /** Saves the email along with the record of it, at most once a day. */
    static async remind(
        checkoutId: string,
        by: string,
        mail: (owed: Array<CheckEnrollment>) => object
    ): Promise<CheckAnswer> {
        const remindedAt = new Date().toISOString();
        const email = this.database.doc(
            `mail/check-reminder-${checkoutId}-${remindedAt.slice(0, 10)}`
        );
        try {
            return await this.change(
                checkoutId,
                (enrollments, update, transaction) => {
                    const owed = enrollments.filter(isOwed);
                    if (owed.length === 0) return { refused: 'changed' };
                    transaction.create(email, mail(owed));
                    for (const { id } of owed) {
                        update(id, {
                            'check.remindedAt': remindedAt,
                            'check.remindedBy': by,
                        });
                    }
                    return { isDone: true };
                }
            );
        } catch (error) {
            if ((error as { code?: unknown }).code !== ALREADY_EXISTS) {
                throw error;
            }
            return { refused: 'remindedToday' };
        }
    }

    /** Nothing until staff have written both, so families can't use it yet. */
    static async getInstructions(): Promise<CheckInstructions | undefined> {
        const { payTo, mailTo } = await this.getSavedInstructions();
        return payTo && mailTo ? { payTo, mailTo } : undefined;
    }

    static async getSavedInstructions(): Promise<CheckInstructions> {
        const saved = await this.database.doc(INSTRUCTIONS).get();
        return {
            payTo: saved.get('payTo') ?? '',
            mailTo: saved.get('mailTo') ?? '',
        };
    }

    static async saveInstructions(
        instructions: CheckInstructions
    ): Promise<void> {
        await this.database.doc(INSTRUCTIONS).set(instructions);
    }

    private static async change(
        checkoutId: string,
        decide: (
            enrollments: Array<CheckEnrollment>,
            update: (id: string, change: Record<string, unknown>) => void,
            transaction: Transaction
        ) => CheckAnswer
    ): Promise<CheckAnswer> {
        return await this.database.runTransaction(async (transaction) => {
            const { docs } = await transaction.get(this.ofCheckout(checkoutId));
            return decide(
                readChecks(docs),
                (id, change) =>
                    transaction.update(this.enrollments.doc(id), change),
                transaction
            );
        });
    }

    private static ofCheckout(checkoutId: string) {
        return this.enrollments.where('checkoutId', '==', checkoutId);
    }

    private static get enrollments() {
        return this.database.collection('enrollment');
    }

    private static get database() {
        return DatabaseUtility.getDatabase();
    }
}

const INSTRUCTIONS = 'config/checkInstructions';

/** Leaves out any that weren't paid by check. */
const readChecks = (
    docs: Array<QueryDocumentSnapshot>
): Array<CheckEnrollment> =>
    docs
        .map((doc) => ({ ...(doc.data() as ClassEnrollmentDbo), id: doc.id }))
        .filter(
            (enrollment): enrollment is CheckEnrollment =>
                !!enrollment.check && !!enrollment.checkoutId
        );

export const isOwed = ({
    status,
    finalCost,
    check,
}: CheckEnrollment): boolean =>
    status === 'enrolled' && finalCost > 0 && !check.received;

export const totalOf = (
    enrollments: Array<Pick<ClassEnrollmentDbo, 'finalCost'>>
): number =>
    cents(enrollments.reduce((sum, { finalCost }) => sum + finalCost, 0)) / 100;

const cents = (amount: number) => Math.round(amount * 100);
