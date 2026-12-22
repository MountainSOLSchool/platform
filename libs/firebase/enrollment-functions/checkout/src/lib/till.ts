import type { Caller } from '@sol/firebase/functions';
import { type Braintree, paymentRefusal } from '@sol/payments/braintree';
import {
    type PaymentRefusal,
    SystemPaymentCategory,
} from '@sol/payments/domain';
import type {
    CheckoutRefusal,
    CheckoutResponse,
} from '@sol/ts/firebase/api-types';
import {
    CheckoutRepository,
    ClassesUnavailableError,
} from './checkout.repository';

export const refused = (refusal: CheckoutRefusal): CheckoutResponse => ({
    refused: refusal,
});

/** Takes the money, and makes sure it's never kept for nothing. */
export class Till {
    constructor(
        private readonly user: Caller,
        private readonly studentIds: Array<string>,
        private readonly braintree: Braintree
    ) {}

    async charge(
        checkoutId: string,
        amount: number,
        email: string,
        { nonce, deviceData }: { nonce: string; deviceData: string }
    ): Promise<CheckoutResponse> {
        let result: Awaited<ReturnType<Braintree['transact']>>;
        try {
            result = await this.braintree.transact({
                amount,
                nonce,
                deviceData,
                customer: { email },
                // How we find the payment again if we lose track of it.
                orderId: checkoutId,
                customFields: { purpose: SystemPaymentCategory.Tuition },
            });
        } catch (error) {
            // It may have gone through, so the family's place stays taken
            // until `settle` has looked.
            console.error(`Checkout ${checkoutId}: no answer`, error);
            return refused({ reason: 'unsure' });
        }
        if (!result.success) {
            return await this.refuse(
                checkoutId,
                { reason: 'declined' },
                paymentRefusal(result.transaction)
            );
        }
        return await this.save(checkoutId, result.transaction.id);
    }

    /** Nothing comes back when it was never paid, and is now forgotten. */
    async settle(checkoutId: string): Promise<CheckoutResponse | undefined> {
        const sale = await this.braintree.findSaleByOrderId(checkoutId);
        if (sale) return await this.save(checkoutId, sale.id);
        await CheckoutRepository.forget(this.user.uid, checkoutId);
        return undefined;
    }

    async save(
        checkoutId: string,
        transactionId?: string
    ): Promise<CheckoutResponse> {
        const save = () =>
            CheckoutRepository.complete(
                this.user.uid,
                this.studentIds,
                checkoutId,
                transactionId
            );
        try {
            return { enrolled: await save() };
        } catch (error) {
            const isExpected = error instanceof ClassesUnavailableError;
            if (!isExpected) {
                console.error(`Checkout ${checkoutId}: not saved`, error);
            }
            // The save can work even though its answer was lost.
            const saved = await CheckoutRepository.getEnrolled(
                this.user.uid,
                checkoutId
            );
            if (saved) return { enrolled: saved };

            if (transactionId && !(await this.cancel(transactionId))) {
                console.error(
                    `Checkout ${checkoutId}: PAID BUT NOT ENROLLED, transaction ${transactionId}`
                );
                return refused({ reason: 'unsure' });
            }
            return await this.refuse(
                checkoutId,
                isExpected
                    ? { reason: 'classesUnavailable', classes: error.classes }
                    : { reason: 'cancelled' }
            );
        }
    }

    private async cancel(transactionId: string): Promise<boolean> {
        try {
            return (await this.braintree.refund(transactionId)).success;
        } catch (error) {
            console.error(`Could not cancel ${transactionId}`, error);
            return false;
        }
    }

    private async refuse(
        checkoutId: string,
        refusal: CheckoutRefusal,
        /** For staff, so it's saved beside the answer and never in it. */
        paymentRefusal?: PaymentRefusal
    ): Promise<CheckoutResponse> {
        const answer = refused(refusal);
        await CheckoutRepository.refuse(
            this.user.uid,
            checkoutId,
            answer,
            paymentRefusal
        );
        return answer;
    }
}
