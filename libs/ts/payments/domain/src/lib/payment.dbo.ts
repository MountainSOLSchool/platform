export type PaymentType = 'donation' | 'service_payment';
export type PaymentStatus = 'pending' | 'completed' | 'failed' | 'refunded';
export type PaymentMethod = 'venmo' | 'card' | 'apple_pay' | 'google_pay';

/** From the type Braintree gives the browser. Google Pay is still "Android". */
export function toPaymentMethod(braintreeType?: string): PaymentMethod {
    switch (braintreeType) {
        case 'VenmoAccount':
            return 'venmo';
        case 'ApplePayCard':
            return 'apple_pay';
        case 'AndroidPayCard':
            return 'google_pay';
        default:
            return 'card';
    }
}

/**
 * Why Braintree or the bank refused a sale. For staff only: fraud reasons must
 * never reach the payer, so keep this out of function responses.
 */
export interface PaymentRefusal {
    /** Braintree's transaction status, e.g. `gateway_rejected`. */
    status: string;
    /** Set when Braintree refused it, e.g. `duplicate` or `fraud`. */
    gatewayRejectionReason?: string;
    /** Set when the bank answered, e.g. `2001`. */
    processorResponseCode?: string;
    /** e.g. `Insufficient Funds`. */
    processorResponseText?: string;
}

export interface PaymentDbo {
    amount: number;
    currency: string;
    paymentMethod: PaymentMethod;
    paymentType: PaymentType;
    transactionId?: string;
    status: PaymentStatus;
    timestamp: Date;
    completedAt?: Date;
    errors?: string[];
    refusal?: PaymentRefusal;
    payerName: string;
    payerEmail: string;
    payerAddress?: string;
    invoiceNumber?: string;
    purpose?: string;
    categoryId: string;
    /** Name at time of payment, so records stay readable if the category is renamed. */
    categoryName?: string;
    referralSource?: string;
    source?: string;
}
