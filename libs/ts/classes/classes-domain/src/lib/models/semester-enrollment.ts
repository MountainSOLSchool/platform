export type SemesterEnrollment = {
    id: string;
    studentName: string;
    studentId: string;
    finalCost: number;
    transactionId: string;
    timestamp: { _seconds: number };
    discounts: Array<{ amount: number; description: string }>;
    status?: 'enrolled' | 'revoked';
    enrollmentType?: 'standard' | 'addendum';
    originalEnrollmentId?: string;
    additionalOptionIdsByClassId?: Record<string, Array<string>>;
    /** Human-readable titles of the enrolled classes, resolved server-side. */
    classNames?: Array<string>;
    /** Shared by every child enrolled at once. */
    checkoutId?: string;
    /** Names of the other students the same payment was for. */
    paidTogetherWith?: Array<string>;
    /** Paid by check. Nothing has been paid until there's a `receivedOn`. */
    check?: { dueOn: string; receivedOn?: string };
} & (
    | {
          /** @deprecated Only old records have unqualified classes */
          classIds: Array<string>;
      }
    | {
          classes: Array<{ id: string; semesterId: string }>;
      }
);
