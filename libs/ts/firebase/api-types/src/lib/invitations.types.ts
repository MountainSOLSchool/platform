import type { AudienceContact } from './contact-audiences.types';

export interface GetInvitationRequest {
    /** Families already in one of its classes aren't invited. */
    semesterId: string;
    /** Invite that semester's families, instead of the past year's. */
    fromSemesterId?: string;
}

export interface GetInvitationResponse {
    contacts: Array<AudienceContact>;
    /** Would be invited, but asked not to be. */
    leftOut: Array<AudienceContact>;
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
