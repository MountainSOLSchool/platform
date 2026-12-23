import type { RevokeRefusal } from '@sol/ts/firebase/api-types';

/** Why nothing was refunded, and what staff can do about it. */
export function explainRefusal(
    refusal: RevokeRefusal,
    { studentName, paidWith }: { studentName: string; paidWith: string }
): string {
    const nothingChanged = `Nothing was refunded, and ${studentName} is still enrolled.`;
    switch (refusal.reason) {
        case 'notSettled':
            return refusal.isPaymentShared
                ? `It's too soon to refund this. The payment also paid for ${paidWith || 'another child'}, and part of a payment can only be refunded about two days after it was made. ${nothingChanged} Try again once two days have passed.`
                : `It's too soon to refund part of this payment. That works about two days after it was made. ${nothingChanged} Try again once two days have passed, or revoke every class with a full refund, which works right away.`;
        case 'refundDeclined':
            return `Braintree didn't accept the refund${refusal.details ? `: ${refusal.details}` : '.'} ${nothingChanged}`;
        case 'checkChanged':
            return `Someone just changed whether this check was received. Nothing was revoked. Reload the page, then try again.`;
        case 'underWay':
            return `Someone is already revoking this enrollment. Reload the page in a minute to see the result.`;
    }
}
