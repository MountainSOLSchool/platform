import { Timestamp } from 'firebase-admin/firestore';
import type { PaymentRefusal } from '@sol/payments/domain';

interface ReceivedCheck {
    /** `yyyy-mm-dd` */
    on: string;
    number?: string;
    /** Who recorded it, and when. */
    by: string;
    at: string;
}

export type ClassEnrollmentDbo = {
    id?: string;
    relatedId?: string;
    studentId?: string;
    userId: string;
    timestamp?: Timestamp;
    studentName: string;
    contactEmail: string;
    finalCost: number;
    discountIds: Array<string>;
    discounts: Array<{
        amount: number;
        description: string;
    }>;
    transactionId?: string;
    status: 'pending' | 'enrolled' | 'failed' | 'revoked';
    failures?: Array<string>;
    refusal?: PaymentRefusal;
    isSignedUpForSolsticeEmails?: boolean;
    releaseSignatures?: Array<{
        name: string;
        signature: string;
    }>;
    additionalOptionIdsByClassId: Record<string, Array<string>>;
    enrollmentType?: 'standard' | 'addendum';
    originalEnrollmentId?: string;
    /** False until the child is in every class. Missing on older records. */
    areClassesSaved?: boolean;
    /** Shared by every child paid for together, as is `transactionId`. */
    checkoutId?: string;
    /** Amounts chosen on sliding scales, for pricing it again. */
    userCostsToClassIds?: Record<string, number>;
    /** Discounts a brother's or sister's classes helped to reach. */
    sharedDiscountIds?: Array<string>;
    /** What was paid at first. `finalCost` goes down with partial refunds. */
    paidAmount?: number;
    /** Everything given back from this enrollment. */
    refundedAmount?: number;
    /**
     * Paid by check. The same on every child of a checkout, and nothing has
     * been paid until there's a `received`.
     */
    check?: {
        /** `yyyy-mm-dd` */
        dueOn: string;
        received?: ReceivedCheck;
        /** Recorded by mistake, or returned by the bank. */
        undone?: Array<ReceivedCheck & { undoneBy: string; undoneAt: string }>;
        remindedAt?: string;
        remindedBy?: string;
    };
    /**
     * Staff's choice on cancelling: whether the account still sees the child.
     * Cancelled ones without it are older, and don't give access.
     */
    childAccess?: 'kept' | 'removed';
    /** A refund is under way, so another can't start. */
    refundStartedAt?: string;
} & (
    | {
          /** @deprecated Only old records have unqualified classes */
          classIds: Array<string>;
      }
    | {
          classes: Array<{ id: string; semesterId: string }>;
      }
);
