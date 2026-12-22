import { type Braintree, MONEY_IN_STATUSES } from '@sol/payments/braintree';
import {
    UNFINISHED_AFTER_MS,
    type UnfinishedCheckout,
} from './find-unfinished-checkouts';

/**
 * The payment for a checkout, if it was charged. The current enrollment's has
 * no order id to look for: giving each try its own would stop Braintree from
 * rejecting a double click as a duplicate. So it's matched on what we do know,
 * and has to be a payment no enrollment has.
 */
export async function findSaleId(
    braintree: Pick<Braintree, 'findSaleByOrderId' | 'getSalesInRange'>,
    { id, startedAt, total, email, recordedTransactionIds }: UnfinishedCheckout
): Promise<string | undefined> {
    if (total <= 0) return undefined;
    if (!recordedTransactionIds) {
        return (await braintree.findSaleByOrderId(id))?.id;
    }
    const sales = await braintree.getSalesInRange(
        startedAt,
        new Date(startedAt.getTime() + UNFINISHED_AFTER_MS)
    );
    return sales.find(
        (sale) =>
            MONEY_IN_STATUSES.has(sale.status) &&
            sale.amount === total &&
            sale.payerEmail.toLowerCase() === email.toLowerCase() &&
            !recordedTransactionIds.has(sale.id)
    )?.id;
}
