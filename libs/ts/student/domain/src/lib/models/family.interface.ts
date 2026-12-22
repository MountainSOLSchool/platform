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

export interface FamilyChild {
    id: string;
    firstName: string;
    lastName: string;
    /** Sections where this child's details are not the family's. */
    different: Array<FamilySection>;
}
