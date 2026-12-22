import type { FamilySection } from '@sol/student/domain';

export interface TextQuestion {
    /** Where the answer lives, like `contact.email`. */
    path: string;
    label: string;
    hint?: string;
    kind?: 'text' | 'email' | 'phone';
    /** Lets the phone offer the parent's own saved details. */
    autocomplete?: string;
    inputmode?: 'numeric';
}

export interface PeopleQuestion {
    path: string;
    /** The first ones can't be removed. */
    fewest: number;
    person: string;
    add: string;
    /** Asked about each person; paths continue from the person. */
    each: Array<TextQuestion>;
}

export type ScreenPart =
    | { type: 'text'; question: TextQuestion }
    | { type: 'people'; question: PeopleQuestion }
    | { type: 'insurance' };

export interface FamilyScreen {
    id: string;
    title: string;
    intro?: string;
    sections: Array<FamilySection>;
    parts: Array<ScreenPart>;
}

export const MOST_PEOPLE = 10;

const text = (question: TextQuestion): ScreenPart => ({
    type: 'text',
    question,
});

const NAME = { path: 'name', label: 'Full name' };
const PHONE: TextQuestion = { path: 'phone', label: 'Phone', kind: 'phone' };

/** Same questions as the current enrollment, one topic at a time. */
export const FAMILY_SCREENS: Array<FamilyScreen> = [
    {
        id: 'about-you',
        title: 'About you',
        intro: "We'll send receipts and class news here.",
        sections: ['contact'],
        parts: [
            text({
                path: 'contact.firstName',
                label: 'First name',
                autocomplete: 'given-name',
            }),
            text({
                path: 'contact.lastName',
                label: 'Last name',
                autocomplete: 'family-name',
            }),
            text({
                path: 'contact.email',
                label: 'Email',
                kind: 'email',
                autocomplete: 'email',
            }),
            text({
                path: 'contact.phone',
                label: 'Mobile phone',
                kind: 'phone',
                autocomplete: 'tel',
            }),
        ],
    },
    {
        id: 'home',
        title: 'Home address',
        sections: ['address'],
        parts: [
            text({
                path: 'address.street',
                label: 'Street address',
                autocomplete: 'address-line1',
            }),
            text({
                path: 'address.city',
                label: 'City',
                autocomplete: 'address-level2',
            }),
            text({
                path: 'address.state',
                label: 'State',
                autocomplete: 'address-level1',
            }),
            text({
                path: 'address.zip',
                label: 'ZIP code',
                autocomplete: 'postal-code',
                inputmode: 'numeric',
            }),
        ],
    },
    {
        id: 'guardians',
        title: 'Parents and guardians',
        intro: 'Everyone who is responsible for your children, starting with you.',
        sections: ['guardians'],
        parts: [
            {
                type: 'people',
                question: {
                    path: 'guardians',
                    fewest: 1,
                    person: 'Parent or guardian',
                    add: 'Add another parent or guardian',
                    each: [
                        NAME,
                        {
                            path: 'relationship',
                            label: 'Relationship to your children',
                            hint: 'Like mother, father or grandparent',
                        },
                        PHONE,
                        { path: 'email', label: 'Email', kind: 'email' },
                    ],
                },
            },
        ],
    },
    {
        id: 'emergency',
        title: "If we can't reach you",
        intro: 'Two people we can call in an emergency.',
        sections: ['emergencyContacts'],
        parts: [
            {
                type: 'people',
                question: {
                    path: 'emergencyContacts',
                    fewest: 2,
                    person: 'Emergency contact',
                    add: 'Add another contact',
                    each: [
                        NAME,
                        {
                            path: 'relationship',
                            label: 'How do they know your family?',
                            hint: 'Like aunt, neighbor or friend',
                        },
                        PHONE,
                    ],
                },
            },
        ],
    },
    {
        id: 'pickup',
        title: 'Picking up',
        intro: 'Who else may pick up your children? You can leave this empty.',
        sections: ['pickup'],
        parts: [
            text({
                path: 'pickup.codeWord',
                label: 'Pickup code word',
                hint: 'Anyone picking up has to say this word.',
            }),
            {
                type: 'people',
                question: {
                    path: 'pickup.people',
                    fewest: 0,
                    person: 'Pickup person',
                    add: 'Add someone else who may pick up',
                    each: [
                        NAME,
                        {
                            path: 'relationship',
                            label: 'How do they know your family?',
                        },
                        PHONE,
                    ],
                },
            },
        ],
    },
    {
        id: 'doctor',
        title: 'Doctor and insurance',
        sections: ['doctor', 'insurance'],
        parts: [
            text({ path: 'doctor.name', label: "Doctor's name" }),
            text({
                path: 'doctor.phone',
                label: "Doctor's phone",
                kind: 'phone',
            }),
            { type: 'insurance' },
        ],
    },
];

export const INSURANCE_QUESTIONS: Array<TextQuestion> = [
    { path: 'insurance.company', label: 'Insurance company' },
    { path: 'insurance.memberId', label: 'Member ID' },
];

export const findScreen = (
    id: string | null | undefined
): FamilyScreen | undefined => FAMILY_SCREENS.find((s) => s.id === id);
