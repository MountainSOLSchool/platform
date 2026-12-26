import type { CheckDue } from './check.types';

/** What one child is taking. */
export interface CheckoutChild {
    childId: string;
    classes: Array<{
        id: string;
        semesterId: string;
        optionIds: Array<string>;
        /** The amount chosen on a sliding scale. */
        amount?: number;
    }>;
}

export interface PriceCheckoutRequest {
    children: Array<CheckoutChild>;
    /** Typed by the parent. A multi-class discount applies without a code. */
    discountCodes: Array<string>;
}

export interface CheckoutPrice {
    total: number;
    originalTotal: number;
    /** Only codes that exist. The amount is 0 for one that doesn't apply. */
    discounts: Array<{
        code: string;
        amount: number;
        /** Brothers' and sisters' classes counted toward its minimum. */
        isShared?: boolean;
    }>;
}

export interface PriceCheckoutResponse {
    total: number;
    /** In the order they were asked about. */
    children: Array<CheckoutPrice>;
    /** Set when a code lets them pay this by check. */
    check?: CheckDue & { code: string };
}

export interface CheckoutRequest extends PriceCheckoutRequest {
    /**
     * Made by the page, one per payment. Sending the same one again gives the
     * first answer again, so a lost connection can't charge twice.
     */
    checkoutId: string;
    expectedTotal: number;
    /** They were shown a check to send. The server decides if they may. */
    isByCheck?: boolean;
    /** Not needed when there's nothing to pay, or it's by check. */
    paymentMethod?: { nonce: string; deviceData: string };
}

export type CheckoutRefusal =
    | { reason: 'priceChanged' }
    | {
          reason: 'classesUnavailable';
          classes: Array<{ id: string; isClosed: boolean; spotsLeft: number }>;
      }
    | { reason: 'alreadyEnrolled'; childId: string; classId: string }
    | { reason: 'notSigned' }
    | { reason: 'detailsMissing' }
    | { reason: 'declined' }
    /** Another payment from this family hasn't finished. */
    | { reason: 'inProgress' }
    /** Not saved, and the payment was cancelled. */
    | { reason: 'cancelled' }
    /** We can't tell if it was paid. The next try finds out first. */
    | { reason: 'unsure' };

export type CheckoutResponse =
    | { enrolled: { total: number; email: string; check?: CheckDue } }
    | { refused: CheckoutRefusal };
