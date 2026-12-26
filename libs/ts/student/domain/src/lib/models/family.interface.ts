import type { ChildAnswers } from './child.interface';
import type { FamilySignature } from './permission.interface';

export interface FamilyGuardian {
    name: string;
    relationship: string;
    phone: string;
    email: string;
}

export interface FamilyPerson {
    name: string;
    relationship: string;
    phone: string;
}

/** What brothers and sisters usually share, so a parent types it once. */
export interface Family {
    contact: {
        firstName: string;
        lastName: string;
        email: string;
        phone: string;
    };
    address: { street: string; city: string; state: string; zip: string };
    /** Whether a guardian lives with a child is kept on that child. */
    guardians: Array<FamilyGuardian>;
    pickup: { codeWord: string; people: Array<FamilyPerson> };
    emergencyContacts: Array<FamilyPerson>;
    doctor: { name: string; phone: string };
    insurance: { isInsured: boolean; company: string; memberId: string };
}

export type FamilySection = keyof Family;

/** Children to change in a section even though theirs is different. */
export type AlsoUpdate = Partial<Record<FamilySection, Array<string>>>;

export interface FamilyChild {
    id: string;
    firstName: string;
    lastName: string;
    /** Added by the parent and not enrolled in anything yet. */
    isNew: boolean;
    /** Nobody has checked these details in two years. */
    isReviewDue: boolean;
    enrolledClassIds: Array<string>;
    /** Missing for a new child, and from an answer by an earlier release. */
    completedUnitIds?: Array<string>;
    /**
     * Semesters whose signed permissions still count, so adding a class needs
     * no new signature.
     */
    signedSemesterIds: Array<string>;
    /** This child's own version of the sections that aren't the family's. */
    different: Partial<Family>;
    details: ChildAnswers;
}

/** Where a parent is in an enrollment they haven't finished. */
export interface FamilyProgress {
    /** The children being enrolled. Nothing until the parent has chosen. */
    going?: Array<string>;
    /**
     * Sections saved or confirmed during this enrollment, under `family` or a
     * child's id.
     */
    reviewed: Record<string, Array<string>>;
    /** Children by the class they're taking, once the parent has said. */
    taking: Record<string, Array<string>>;
    /** Typed but not saved yet, by screen. Unchecked. */
    unfinished: Record<string, unknown>;
    /** Gone once something that was signed for has changed. */
    signature?: FamilySignature;
}
