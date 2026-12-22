interface Payment {
    id: string;
    transactionId: string;
    amount: number;
    /** What we refunded for this row, when we know. */
    recordedRefund?: number;
}

/**
 * How much of each payment's refunds belongs to each row. One payment can
 * cover several children, and Braintree only has a total. What we refunded
 * ourselves goes to the child it was for; refunds made in Braintree directly
 * fill up the rows in order.
 */
export function splitRefunds(
    rows: Array<Payment>,
    statuses: ReadonlyMap<string, { refundedAmount: number }>
): Map<string, number> {
    const byTransaction = new Map<string, Array<Payment>>();
    for (const row of rows) {
        if (!row.transactionId) continue;
        byTransaction.set(row.transactionId, [
            ...(byTransaction.get(row.transactionId) ?? []),
            row,
        ]);
    }
    const refunds = new Map<string, number>();
    for (const [transactionId, sharing] of byTransaction) {
        const total = statuses.get(transactionId)?.refundedAmount ?? 0;
        if (sharing.length === 1) {
            refunds.set(sharing[0].id, total);
            continue;
        }
        let unexplained =
            cents(total) -
            sharing.reduce(
                (sum, { recordedRefund = 0 }) => sum + cents(recordedRefund),
                0
            );
        for (const { id, amount, recordedRefund = 0 } of sharing) {
            const more = Math.min(
                Math.max(0, unexplained),
                Math.max(0, cents(amount) - cents(recordedRefund))
            );
            unexplained -= more;
            refunds.set(id, (cents(recordedRefund) + more) / 100);
        }
    }
    return refunds;
}

const cents = (amount: number) => Math.round(amount * 100);
