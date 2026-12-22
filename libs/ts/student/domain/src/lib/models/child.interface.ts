export type TshirtSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | '2XL';
export type PhotoPermission = 'yes' | 'yesNoName' | 'no';

export interface Medication {
    name: string;
    dosage: string;
    doctor: string;
}

/** What a parent answers about one child, apart from the family's details. */
export interface ChildDetails {
    /** `birthDate` is a calendar day, like 2016-06-15. */
    basics: { firstName: string; lastName: string; birthDate: string };
    about: {
        pronouns: string;
        school: string;
        tshirtSize: TshirtSize;
        email: string;
        phone: string;
        notes: string;
    };
    livesWith: Array<{ name: string; lives: boolean }>;
    health: {
        hasLifeThreateningAllergy: boolean;
        allergies: string;
        medications: Array<Medication>;
        /** False means the child doesn't need medication during class. */
        mayGiveMedication: boolean;
        heightFeet: number;
        heightInches: number;
        weightPounds: number;
        medicalNotes: string;
    };
    outdoors: {
        sunscreen: boolean;
        naturalBugSpray: boolean;
        deetBugSpray: boolean;
        photos: PhotoPermission;
    };
}

export type ChildSection = keyof ChildDetails;

/** What's on file. An answer that was never given is left out, not guessed. */
export type ChildAnswers = {
    [S in Exclude<ChildSection, 'livesWith'>]?: Partial<ChildDetails[S]>;
} & { livesWith?: Array<{ name: string; lives?: boolean }> };
