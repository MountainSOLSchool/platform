export type PermissionId = 'medical' | 'liability';

export interface PermissionVersion {
    id: PermissionId;
    version: number;
}

/** What a parent agrees to. The text is what counts; the summary helps. */
export interface PermissionWording {
    title: string;
    /** Short points shown above the text. Empty when there are none. */
    summary: Array<string>;
    /** Plain text, with a blank line between paragraphs. */
    text: string;
}

/** Never changed once published: new wording is a new version. */
export interface PermissionDocument
    extends PermissionVersion, PermissionWording {
    publishedAt?: string;
}

/** A signature that still counts for the enrollment in progress. */
export interface FamilySignature {
    name: string;
    signedAt: string;
    childIds: Array<string>;
}
