import type { AudienceContact } from './contact-audiences.types';

export interface GetInvitationRequest {
    /** Families already in one of its classes aren't invited. */
    semesterId: string;
    /** Invite that semester's families, instead of the past year's. */
    fromSemesterId?: string;
    /** The classes the invitation is for, to see which children fit. */
    classIds: Array<string>;
}

/** Why a family is on the list, strongest first. The last isn't invited. */
export type InviteReason =
    'closeToFinishing' | 'semester' | 'gradeUnknown' | 'noFit';

/** Says nothing about which child it is, or their age. */
export interface PastFamily extends AudienceContact {
    reason: InviteReason;
    /** With `semester`: the latest one they were in, if it's known. */
    semesterId?: string;
    /** Classes that at least one of their children could join. */
    fits: Array<string>;
    /** Classes with a unit one of them needs to finish a path. */
    neededClassIds: Array<string>;
    /** Asked not to be invited. */
    isLeftOut: boolean;
}

export interface GetInvitationResponse {
    /** In the order to show them. */
    families: Array<PastFamily>;
    /** Where checks are mailed, or empty if staff haven't said. */
    mailingAddress: string;
}

export interface SentInvitation {
    semesterId: string;
    fromSemesterId?: string;
    sentAt: string;
    families: number;
}

export interface GetSentInvitationsResponse {
    sent: Array<SentInvitation>;
    progress: Array<OutreachProgress>;
}

/** What staff said about one task on the dashboard's Reaching families card. */
export interface OutreachProgress {
    taskId: string;
    who: string;
    isDone: boolean;
}

export interface MarkInvitationSentRequest {
    semesterId: string;
    fromSemesterId?: string;
    families: number;
    isSent: boolean;
}

export interface LeaveOutOfInvitationsRequest {
    email: string;
    isLeftOut: boolean;
}
