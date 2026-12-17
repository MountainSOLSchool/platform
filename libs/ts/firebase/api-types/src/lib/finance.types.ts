import type { PaymentCategory } from './payment-category.types';

/** Where a money-in record came from in Firestore. */
export type FinanceRecordSource = 'payment' | 'donation_venmo' | 'enrollment';

export interface FinanceTransaction {
    /** `<source>/<firestoreDocId>`, stable and used for category overrides. */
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
    method: 'card' | 'venmo' | 'unknown';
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
