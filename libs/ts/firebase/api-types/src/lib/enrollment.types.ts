export type RevokeEnrollmentRequest = {
    enrollmentId: string;
    classIdsToRevoke?: string[];
    refundAmount?: number;
    /** What the page showed for one paid by check, in case that changed. */
    isCheckReceived?: boolean;
    /**
     * The account stops seeing the child, whatever else it enrolled them in.
     * Only when the whole enrollment is cancelled.
     */
    removesAccess?: boolean;
};

export type RevokeEnrollmentResponse =
    | {
          success: true;
          refunded: boolean;
          refundAmount: number;
      }
    | { refused: RevokeRefusal };

/** Nothing was refunded, and the student is still enrolled. */
export type RevokeRefusal =
    /** Part of a payment can only be refunded about two days after paying. */
    | { reason: 'notSettled'; isPaymentShared: boolean }
    | { reason: 'refundDeclined'; details: string }
    | { reason: 'underWay' }
    /** Its check arrived, or didn't after all, since the page loaded. */
    | { reason: 'checkChanged' };

export type PreviewPartialRevokeRequest = {
    enrollmentId: string;
    classIdsToRevoke: string[];
};

export type PreviewPartialRevokeResponse = {
    originalCost: number;
    recalculatedCost: number;
    suggestedRefund: number;
    classNames: Array<{ id: string; semesterId: string; name: string }>;
};
