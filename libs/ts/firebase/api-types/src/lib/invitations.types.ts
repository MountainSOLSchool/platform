import type { AudienceContact } from './contact-audiences.types';

export interface GetInvitationRequest {
    /** Families already in one of its classes aren't invited. */
    semesterId: string;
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
    sentAt: string;
    families: number;
}

export interface GetSentInvitationsResponse {
    sent: Array<SentInvitation>;
}

export interface MarkInvitationSentRequest {
    semesterId: string;
    families: number;
    isSent: boolean;
}

export interface LeaveOutOfInvitationsRequest {
    email: string;
    isLeftOut: boolean;
}
