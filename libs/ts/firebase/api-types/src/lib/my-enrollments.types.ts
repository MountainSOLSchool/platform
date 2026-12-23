/** Everything a parent has enrolled in: who's in what, and what was paid. */
export interface MyEnrollmentsResponse {
    children: Array<EnrolledChild>;
    /** Newest first. */
    payments: Array<FamilyPayment>;
    /** Whether any semester is open for enrolling. */
    canEnroll: boolean;
}

export interface EnrolledChild {
    id: string;
    name: string;
    /** Soonest first, past ones included. */
    classes: Array<EnrolledClass>;
}

export interface EnrolledClass {
    id: string;
    semesterId: string;
    title: string;
    weekday: string;
    dailyTimes: string;
    startMs: number;
    endMs: number;
    location: string;
    /** Extras they have, such as early dropoff. */
    extras: Array<string>;
    /** Set while its semester is open: the enrollment to add to. */
    openEnrollmentId?: string;
    hasMoreExtras: boolean;
}

/** One charge or check, for every child enrolled at once. */
export interface FamilyPayment {
    id: string;
    paidAtMs: number;
    transactionId: string;
    total: number;
    /** What discounts took off. */
    saved: number;
    refunded: number;
    /** Paid by check. Until there's a `receivedOn`, `total` is still owed. */
    check?: { dueOn: string; receivedOn?: string };
    children: Array<{
        name: string;
        classTitles: Array<string>;
        paid: number;
        refunded: number;
        isCancelled: boolean;
    }>;
}
