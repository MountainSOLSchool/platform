import { checkFamily, Family } from '@sol/student/domain';
import { choice, ScreenFor, text, TextQuestion, YES_OR_NO } from './screen';

export type FamilyScreen = ScreenFor<Family>;

const NAME = { path: 'name', label: 'Full name' };
const PHONE: TextQuestion = { path: 'phone', label: 'Phone', kind: 'phone' };

/** Same questions as the current enrollment, one topic at a time. */
const SCREENS: Array<Omit<FamilyScreen, 'key' | 'check'>> = [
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
                type: 'list',
                question: {
                    path: 'guardians',
                    fewest: 1,
                    item: 'Parent or guardian',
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
                type: 'list',
                question: {
                    path: 'emergencyContacts',
                    fewest: 2,
                    item: 'Emergency contact',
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
        intro: 'How we make sure your children go home with the right person.',
        sections: ['pickup'],
        parts: [
            text({
                path: 'pickup.codeWord',
                label: 'Pickup code word',
                hint: 'Choose one word for all your children. Anyone picking them up has to say it.',
            }),
            {
                type: 'list',
                question: {
                    path: 'pickup.people',
                    title: 'Who else may pick them up?',
                    intro: "Tap an emergency contact or add someone else. Skip this if it's only you.",
                    fewest: 0,
                    item: 'Pickup person',
                    add: 'Add someone else',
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
            choice({
                path: 'insurance.isInsured',
                label: 'Do you have health insurance?',
                hint: "It's fine if you don't.",
                options: YES_OR_NO,
            }),
            {
                ...text({
                    path: 'insurance.company',
                    label: 'Insurance company',
                }),
                when: { path: 'insurance.isInsured', is: true },
            },
            {
                ...text({ path: 'insurance.memberId', label: 'Member ID' }),
                when: { path: 'insurance.isInsured', is: true },
            },
        ],
    },
];

export const FAMILY_SCREENS: Array<FamilyScreen> = SCREENS.map((screen) => ({
    ...screen,
    key: screen.id,
    check: checkFamily,
}));

export const findScreen = (
    id: string | null | undefined
): FamilyScreen | undefined => FAMILY_SCREENS.find((s) => s.id === id);
