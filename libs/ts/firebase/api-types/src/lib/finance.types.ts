import type { PaymentCategory } from './payment-category.types';

/** Where a money-in record came from in Firestore. */
/** `braintreeStatus` for a transaction id Braintree has no record of. */
export const NOT_IN_BRAINTREE = 'not_in_braintree';

/** Braintree statuses (plus NOT_IN_BRAINTREE) where no money was collected. */
export const UNCOLLECTED_STATUSES: readonly string[] = [
    NOT_IN_BRAINTREE,
    'voided',
    'failed',
    'gateway_rejected',
    'processor_declined',
    'settlement_declined',
    'authorization_expired',
];

/** Money actually kept: 0 when never collected, else amount minus refunds. */
export function netAmount(t: {
    amount: number;
    refundedAmount: number;
    braintreeStatus?: string;
}): number {
    return t.braintreeStatus && UNCOLLECTED_STATUSES.includes(t.braintreeStatus)
        ? 0
        : t.amount - t.refundedAmount;
}

export type FinanceRecordSource =
    | 'payment'
    | 'donation_venmo'
    | 'enrollment'
    /** A Braintree sale the portal has no record of (older or made outside it). */
    | 'braintree';

export interface FinanceTransaction {
    /** `<source>/<firestoreDocId>` (or `braintree/<transactionId>`), stable and used for category overrides. */
    id: string;
    source: FinanceRecordSource;
    /** Human label, e.g. "Make Payment", "Donation page", "Class enrollment". */
    sourceLabel: string;
    /** ISO timestamp. */
    date: string;
    amount: number;
    refundedAmount: number;
    /** Empty when uncategorized. */
    categoryId: string;
    categoryName: string;
    categoryOverridden: boolean;
    method: 'card' | 'venmo' | 'apple_pay' | 'google_pay' | 'check' | 'unknown';
    /** Portal record status (completed, enrolled, revoked, ...). */
    status: string;
    /** Braintree status (settled, submitted_for_settlement, voided, ...) when available. */
    braintreeStatus?: string;
    payerName: string;
    payerEmail: string;
    details: string;
    invoiceNumber?: string;
    transactionId: string;
}

export interface GetFinanceTransactionsRequest {
    /** Inclusive start instant (ISO), computed in the viewer's time zone. */
    from: string;
    /** Inclusive end instant (ISO). */
    to: string;
}

export interface GetFinanceTransactionsResponse {
    transactions: FinanceTransaction[];
    categories: PaymentCategory[];
    /** False when Braintree status couldn't be loaded (e.g. emulator); rows still show. */
    braintreeStatusLoaded: boolean;
}

export interface SetTransactionCategoryRequest {
    id: string;
    /** Empty string clears the override. */
    categoryId: string;
}

export interface SetTransactionCategoryResponse {
    success: boolean;
}
