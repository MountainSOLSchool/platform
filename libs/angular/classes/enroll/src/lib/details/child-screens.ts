import {
    checkChild,
    ChildAnswers,
    ChildDetails,
    FamilyChild,
    TSHIRT_SIZES,
} from '@sol/student/domain';
import { Answers, isDone } from './answers';
import { choice, DateQuestion, ScreenFor, text, YES_OR_NO } from './screen';

export type ChildScreen = ScreenFor<ChildDetails>;

const BIRTHDAY: DateQuestion = {
    path: 'basics.birthDate',
    label: 'Birthday',
    hint: 'Like 6 15 2016',
};

export const NEW_CHILD_SCREEN: ChildScreen = {
    id: 'new-child',
    key: 'new-child',
    title: 'Add a child',
    sections: ['basics'],
    check: checkChild,
    parts: [
        text({ path: 'basics.firstName', label: 'First name' }),
        text({ path: 'basics.lastName', label: 'Last name' }),
        { type: 'date', question: BIRTHDAY },
    ],
};

/** Same questions as the current enrollment, in three short screens. */
export function childScreens({
    id,
    firstName: name,
    details,
}: FamilyChild): Array<ChildScreen> {
    const guardians = details.livesWith ?? [];
    const screens: Array<Omit<ChildScreen, 'key' | 'check'>> = [
        {
            id: 'about',
            title: `About ${name}`,
            sections: [
                'basics',
                'about',
                ...(guardians.length > 0 ? (['livesWith'] as const) : []),
            ],
            parts: [
                ...NEW_CHILD_SCREEN.parts,
                text({
                    path: 'about.pronouns',
                    label: 'Pronouns',
                    hint: 'Like she/her, he/him or they/them',
                }),
                text({ path: 'about.school', label: 'School' }),
                choice({
                    path: 'about.tshirtSize',
                    label: 'T-shirt size',
                    hint: 'Adult sizes',
                    options: TSHIRT_SIZES.map((size) => ({
                        label: size,
                        value: size,
                    })),
                }),
                ...guardians.map((guardian, index) =>
                    choice({
                        path: `livesWith.${index}.lives`,
                        label: `Does ${name} live with ${guardian.name}?`,
                        options: YES_OR_NO,
                    })
                ),
                text({
                    path: 'about.email',
                    label: `${name}'s own email`,
                    kind: 'email',
                    isOptional: true,
                }),
                text({
                    path: 'about.phone',
                    label: `${name}'s own phone`,
                    kind: 'phone',
                    isOptional: true,
                }),
                text({
                    path: 'about.notes',
                    label: `Anything you'd like us to know about ${name}?`,
                    hint: 'Likes, dislikes, or changes at home or school',
                    kind: 'long',
                    isOptional: true,
                }),
            ],
        },
        {
            id: 'health',
            title: `${name}'s health`,
            intro: `This helps staff keep ${name} safe.`,
            sections: ['health'],
            parts: [
                choice({
                    path: 'health.hasLifeThreateningAllergy',
                    label: `Does ${name} have a life-threatening allergy?`,
                    options: YES_OR_NO,
                }),
                text({
                    path: 'health.allergies',
                    label: 'Allergies, and what to do for each one',
                    hint: 'Be specific, especially if an EpiPen or similar is needed.',
                    kind: 'long',
                    isOptional: true,
                }),
                {
                    type: 'list',
                    question: {
                        path: 'health.medications',
                        intro: `List each medication ${name} takes routinely, even if it isn't given during Mountain SOL programs. Any medication needed during the program should be given to a designated staff member, who will dispense it.`,
                        fewest: 0,
                        item: 'Medication',
                        add: 'Add a medication',
                        each: [
                            { path: 'name', label: 'Medication name' },
                            { path: 'dosage', label: 'Dosage' },
                            { path: 'doctor', label: 'Prescribing doctor' },
                        ],
                    },
                },
                choice({
                    path: 'health.mayGiveMedication',
                    label: `May staff help give ${name} medication, as prescribed above?`,
                    hint: 'This includes EpiPens and inhalers.',
                    options: [
                        {
                            label: 'Yes, staff may give the medication listed',
                            value: true,
                        },
                        {
                            label: `${name} doesn't need medication`,
                            value: false,
                        },
                    ],
                }),
                {
                    type: 'row',
                    questions: [
                        {
                            path: 'health.heightFeet',
                            label: 'Height, feet',
                            inputmode: 'numeric',
                        },
                        {
                            path: 'health.heightInches',
                            label: 'Height, inches',
                            inputmode: 'decimal',
                        },
                    ],
                },
                text({
                    path: 'health.weightPounds',
                    label: 'Weight, pounds',
                    inputmode: 'decimal',
                }),
                text({
                    path: 'health.medicalNotes',
                    label: 'Other health or medical notes',
                    hint: 'Physical conditions, skin care needs, or behavior staff should be aware of',
                    kind: 'long',
                    isOptional: true,
                }),
            ],
        },
        {
            id: 'outdoors',
            title: `${name} outdoors and in photos`,
            intro: 'Depending on conditions, may staff put these on your child?',
            sections: ['outdoors'],
            parts: [
                choice({
                    path: 'outdoors.sunscreen',
                    label: 'Sunscreen',
                    options: YES_OR_NO,
                }),
                choice({
                    path: 'outdoors.naturalBugSpray',
                    label: 'Natural bug spray',
                    options: YES_OR_NO,
                }),
                choice({
                    path: 'outdoors.deetBugSpray',
                    label: 'DEET bug spray',
                    options: YES_OR_NO,
                }),
                {
                    type: 'note',
                    text: `All students are responsible for their own skin care routines and should be aware of their own needs. Mountain SOL Staff would like to assist students in protecting their skin from bugs and the sun, but Mountain SOL does not assume responsibility for general risks from the outdoors, including bug bites or sunburn. If ${name} has any specific skin care needs, please include them in the notes on the health screen, and we will do our best to assist. If you prefer to use your own protectants, please send ${name} with their own sunscreen or bug spray, and staff will use those instead.`,
                },
                choice({
                    path: 'outdoors.photos',
                    label: `May we use photos of ${name} to promote Mountain SOL?`,
                    options: [
                        { label: 'Yes', value: 'yes' },
                        { label: 'Yes, without a name', value: 'yesNoName' },
                        { label: 'No', value: 'no' },
                    ],
                }),
            ],
        },
    ];
    return screens.map((screen) => ({
        ...screen,
        key: `${id}-${screen.id}`,
        check: checkChild,
    }));
}

const BLANKS: Record<string, Answers> = {
    basics: { firstName: '', lastName: '', birthDate: '' },
    about: { pronouns: '', school: '', email: '', phone: '', notes: '' },
    health: {
        allergies: '',
        medications: [],
        heightFeet: '',
        heightInches: '',
        weightPounds: '',
        medicalNotes: '',
    },
    outdoors: {},
};

/** What's on file, ready to type over. Unanswered choices stay unanswered. */
export function startChildAnswers(
    screen: ChildScreen,
    details: ChildAnswers
): Answers {
    const asTyped = (value: unknown) =>
        typeof value === 'number' ? String(value) : value;
    return Object.fromEntries(
        screen.sections.map((section) => [
            section,
            section === 'livesWith'
                ? details.livesWith
                : Object.fromEntries(
                      Object.entries({
                          ...BLANKS[section],
                          ...details[section],
                      }).map(([key, value]) => [key, asTyped(value)])
                  ),
        ])
    );
}

/** What a brother or sister may share. Never health: a wrong tap could hurt. */
export function sameAs(
    screen: ChildScreen,
    child: FamilyChild,
    others: Array<FamilyChild>
): { label: string; answers: Answers } | undefined {
    if (isDone(screen, child.details)) return undefined;
    const isDoneBy = (other: FamilyChild) =>
        childScreens(other).some(
            (theirs) => theirs.id === screen.id && isDone(theirs, other.details)
        );
    const sibling = others.find(
        (other) => other.id !== child.id && isDoneBy(other)
    );
    if (!sibling) return undefined;
    const { firstName, details } = sibling;
    if (screen.id === 'outdoors') {
        return {
            label: `Same answers as ${firstName}`,
            answers: { outdoors: { ...details.outdoors } },
        };
    }
    return screen.id === 'about' && details.about?.school
        ? {
              label: `Same school as ${firstName}`,
              answers: { about: { school: details.about.school } },
          }
        : undefined;
}

const DAY = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'long',
    timeZone: 'UTC',
});

/** A saved screen in a few short lines. */
export function describeChild(
    screenId: string,
    { basics, about, health, outdoors }: ChildAnswers
): Array<string> {
    const yesNo = (value: boolean | undefined) => (value ? 'yes' : 'no');
    switch (screenId) {
        case 'about':
            return [
                basics?.birthDate
                    ? `Born ${DAY.format(new Date(basics.birthDate))}`
                    : '',
                about?.school ?? '',
                `T-shirt size ${about?.tshirtSize}`,
            ].filter(Boolean);
        case 'health':
            return [
                health?.hasLifeThreateningAllergy
                    ? 'Life-threatening allergy'
                    : 'No life-threatening allergy',
                ...(health?.allergies ? [health.allergies] : []),
                ...(health?.medications ?? []).map(({ name, dosage }) =>
                    [name, dosage].join(', ')
                ),
                health?.mayGiveMedication
                    ? 'Staff may give medication'
                    : 'No medication needed',
            ];
        case 'outdoors':
            return [
                `Sunscreen: ${yesNo(outdoors?.sunscreen)}`,
                `Bug spray: ${
                    [
                        outdoors?.naturalBugSpray && 'natural',
                        outdoors?.deetBugSpray && 'DEET',
                    ]
                        .filter(Boolean)
                        .join(' and ') || 'no'
                }`,
                `Photos: ${
                    outdoors?.photos === 'yesNoName'
                        ? 'yes, without a name'
                        : outdoors?.photos
                }`,
            ];
        default:
            return [];
    }
}
