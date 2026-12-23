import type { Family, FamilyChild } from '@sol/student/domain';
import { childScreens } from './child-screens';
import { describeEveryAnswer } from './every-answer';
import { FAMILY_SCREENS } from './family-screens';
import type { Screen } from './screen';

const family: Family = {
    contact: {
        firstName: 'Robin',
        lastName: 'Alder',
        email: 'robin@test.com',
        phone: '304-555-0101',
    },
    address: {
        street: '12 Sample St',
        city: 'Morgantown',
        state: 'WV',
        zip: '26505',
    },
    guardians: [
        {
            name: 'Sam Rowan',
            relationship: 'Father',
            phone: '304-555-0102',
            email: 'sam@test.com',
        },
    ],
    pickup: {
        codeWord: 'heron',
        people: [
            {
                name: 'Pat Birch',
                relationship: 'Friend',
                phone: '304-555-0103',
            },
        ],
    },
    emergencyContacts: [
        { name: 'May Fir', relationship: 'Aunt', phone: '304-555-0104' },
        { name: 'Ben Finch', relationship: 'Neighbor', phone: '304-555-0105' },
    ],
    doctor: { name: 'Dr. Sample', phone: '304-555-0106' },
    insurance: { isInsured: true, company: 'Sample Health', memberId: 'S-1' },
};
const child: FamilyChild = {
    id: 'fern',
    firstName: 'Fern',
    lastName: 'Alder',
    isNew: false,
    isReviewDue: true,
    enrolledClassIds: [],
    signedSemesterIds: [],
    different: {},
    details: {
        basics: {
            firstName: 'Fern',
            lastName: 'Alder',
            birthDate: '2018-03-09',
        },
        about: {
            pronouns: 'they/them',
            school: 'Sample Elementary',
            tshirtSize: 'S',
            email: 'fern@test.com',
            phone: '304-555-0107',
            notes: 'Shy at first',
        },
        livesWith: [{ name: 'Sam Rowan', lives: false }],
        health: {
            hasLifeThreateningAllergy: true,
            allergies: 'Bees. EpiPen, then 911.',
            medications: [
                { name: 'EpiPen', dosage: '0.15 mg', doctor: 'Dr. Nettle' },
            ],
            mayGiveMedication: true,
            heightFeet: 4,
            heightInches: 0,
            weightPounds: 61.5,
            medicalNotes: 'Wears glasses',
        },
        outdoors: {
            sunscreen: true,
            naturalBugSpray: false,
            deetBugSpray: false,
            photos: 'yesNoName',
        },
    },
};

const shown = (screens: Array<Screen>, saved: object) =>
    screens
        .flatMap((screen) => describeEveryAnswer(screen, saved))
        .map(({ question, answer }) => `${question} ${answer}`)
        .join('\n')
        .replace(/\u2011/g, '-');

/** Every piece of text and number on file, however deep. */
const values = (value: unknown): Array<string> =>
    value && typeof value === 'object'
        ? Object.values(value).flatMap(values)
        : typeof value === 'boolean'
          ? []
          : [String(value)];

describe('describeEveryAnswer', () => {
    it("shows everything on file, or a parent couldn't say it's still correct", () => {
        const all = shown(FAMILY_SCREENS, family);
        for (const value of values(family)) expect(all).toContain(value);

        const ofFern = shown(childScreens(child), child.details);
        const { basics, about, health, livesWith } = child.details;
        for (const value of values({
            name: basics?.firstName,
            about,
            health,
            livesWith,
        })) {
            expect(ofFern).toContain(value);
        }
        expect(ofFern).toContain('Birthday March 9, 2018');
        expect(ofFern).toContain('live with Sam Rowan? No');
        expect(ofFern).toContain('life-threatening allergy? Yes');
        expect(ofFern).toContain('Sunscreen Yes');
        expect(ofFern).toContain('DEET bug spray No');
        expect(ofFern).toContain('Mountain SOL? Yes, without a name');
    });

    it('has a line for every question, so a new one cannot be left out', () => {
        for (const screen of [...FAMILY_SCREENS, ...childScreens(child)]) {
            const lines = describeEveryAnswer(screen, {
                ...family,
                ...child.details,
            });
            const asked = screen.parts.reduce(
                (count, part) =>
                    count +
                    (part.type === 'note'
                        ? 0
                        : part.type === 'row'
                          ? part.questions.length
                          : 1),
                0
            );
            expect(lines.length).toBeGreaterThanOrEqual(asked);
        }
    });

    it('says when there is nothing, instead of leaving it out', () => {
        const [health] = childScreens(child).filter(
            ({ id }) => id === 'health'
        );
        const lines = describeEveryAnswer(health, {
            health: { medications: [], heightInches: 0 },
        });
        expect(lines).toContainEqual({
            question: 'Medication',
            answer: 'None',
        });
        expect(lines).toContainEqual({
            question: 'Other health or medical notes',
            answer: 'None',
        });
        expect(lines).toContainEqual({
            question: 'Height, inches',
            answer: '0',
        });
    });
});
