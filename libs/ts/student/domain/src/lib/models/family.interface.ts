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
    /** This child's own version of the sections that aren't the family's. */
    different: Partial<Family>;
}
