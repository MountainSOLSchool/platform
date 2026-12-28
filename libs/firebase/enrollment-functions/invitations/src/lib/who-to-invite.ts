import type { AudienceContact } from '@sol/ts/firebase/api-types';

/** Families from the past year, without those who enrolled or said no. */
export function whoToInvite(
    recent: ReadonlyArray<AudienceContact>,
    enrolled: ReadonlyArray<AudienceContact>,
    leftOutEmails: ReadonlyArray<string>
): { contacts: Array<AudienceContact>; leftOut: Array<AudienceContact> } {
    const enrolledEmails = new Set(enrolled.map(({ email }) => email));
    const saidNo = new Set(leftOutEmails);
    const notEnrolled = recent.filter(
        ({ email }) => !enrolledEmails.has(email)
    );
    return {
        contacts: notEnrolled.filter(({ email }) => !saidNo.has(email)),
        leftOut: notEnrolled.filter(({ email }) => saidNo.has(email)),
    };
}
