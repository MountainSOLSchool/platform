/** What families are told. Staff write it on the Checks page. */
export interface CheckInstructions {
    payTo: string;
    mailTo: string;
}

/** Dates are days in West Virginia, as `yyyy-mm-dd`. */
export interface CheckDue extends CheckInstructions {
    dueOn: string;
}

/** One check, which can pay for several children. */
export interface FamilyCheck {
    checkoutId: string;
    amount: number;
    /** Given back since it arrived. */
    returned: number;
    enrolledAt: string;
    dueOn: string;
    payerName: string;
    email: string;
    children: Array<{ name: string; classes: Array<string>; amount: number }>;
    remindedAt?: string;
    received?: { on: string; number?: string; by: string };
}

export interface GetChecksResponse {
    checks: Array<FamilyCheck>;
    instructions: CheckInstructions;
}

export interface MarkCheckReceivedRequest {
    checkoutId: string;
    /** What the page showed, in case it has changed since. */
    amount: number;
    receivedOn: string;
    number?: string;
}

export interface CheckRequest {
    checkoutId: string;
}

/** `changed`: someone else got there first, or part of it was cancelled. */
export type CheckAnswer =
    | { isDone: true }
    | { refused: 'changed' | 'moneyReturned' | 'remindedToday' };
