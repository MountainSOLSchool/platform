import type { Family } from '@sol/student/domain';
import {
    type Answers,
    addItem,
    describeSection,
    findProblems,
    finishAnswers,
    followContact,
    formatPhone,
    isDone,
    readAnswer,
    startAnswers,
    writeAnswer,
} from './answers';
import { FAMILY_SCREENS, findScreen } from './family-screens';

const may = { name: 'May', relationship: 'Aunt', phone: '(304) 555-0117' };
const ben = { name: 'Ben', relationship: 'Friend', phone: '(304) 555-0163' };

const family: Family = {
    contact: {
        firstName: 'Robin',
        lastName: 'Alder',
        email: 'robin@example.com',
        phone: '(304) 555-0142',
    },
    address: {
        street: '12 Sample St',
        city: 'Morgantown',
        state: 'WV',
        zip: '26505',
    },
    guardians: [
        {
            name: 'Robin Alder',
            relationship: 'Mother',
            phone: '304-555-0142',
            email: 'robin@example.com',
        },
    ],
    pickup: { codeWord: 'heron', people: [may] },
    emergencyContacts: [may, ben],
    doctor: { name: 'Dr. Sample', phone: '(304) 555-0190' },
    insurance: { isInsured: false, company: '', memberId: '' },
};

const screen = (id: string) => findScreen(id)!;
const pickupPeople = screen('pickup').parts.flatMap((part) =>
    part.type === 'list' ? [part.question] : []
)[0];
const fields = (id: string, answers: Answers) =>
    findProblems(screen(id), answers).map(({ field }) => field);

describe('answers', () => {
    it('reads and writes nested answers without changing the original', () => {
        const before = { pickup: { codeWord: '', people: [may, ben] } };
        const after = writeAnswer(before, 'pickup.people.1.name', 'Benny');
        expect(readAnswer(after, 'pickup.people.1.name')).toBe('Benny');
        expect(readAnswer(after, 'pickup.people.0')).toBe(may);
        expect(before.pickup.people[1].name).toBe('Ben');
    });

    it('starts a new family with what we already know', () => {
        expect(startAnswers(screen('about-you'), {}, 'a@b.test')).toEqual({
            contact: {
                firstName: '',
                lastName: '',
                email: 'a@b.test',
                phone: '',
            },
        });
        expect(
            startAnswers(screen('guardians'), { contact: family.contact }, '')
        ).toEqual({
            guardians: [
                {
                    name: 'Robin Alder',
                    relationship: '',
                    phone: '(304) 555-0142',
                    email: 'robin@example.com',
                },
            ],
        });
    });

    it('makes room for two emergency contacts, keeping one on file', () => {
        const answers = startAnswers(
            screen('emergency'),
            { emergencyContacts: [may] },
            ''
        );
        expect(fields('emergency', answers)).toEqual([
            'emergencyContacts.1.name',
            'emergencyContacts.1.relationship',
            'emergencyContacts.1.phone',
        ]);
    });

    it('ignores an extra person left blank, but not one half filled in', () => {
        const blank = addItem({ pickup: family.pickup }, pickupPeople);
        expect(fields('pickup', blank)).toEqual([]);
        expect(finishAnswers(screen('pickup'), blank)).toEqual({
            pickup: family.pickup,
        });
        expect(
            fields('pickup', writeAnswer(blank, 'pickup.people.1.name', 'Sam'))
        ).toEqual(['pickup.people.1.relationship', 'pickup.people.1.phone']);
    });

    it('points at the right person when a blank one comes first', () => {
        const answers = {
            pickup: {
                codeWord: 'heron',
                people: [
                    { name: '', relationship: '', phone: '' },
                    { ...may, phone: '555' },
                ],
            },
        };
        expect(fields('pickup', answers)).toEqual(['pickup.people.1.phone']);
    });

    it('knows when each screen is finished', () => {
        for (const each of FAMILY_SCREENS) {
            expect(isDone(each, family)).toBe(true);
            expect(isDone(each, {})).toBe(false);
        }
        expect(
            isDone(screen('doctor'), { ...family, insurance: undefined })
        ).toBe(false);
    });

    it('covers every section exactly once', () => {
        expect(
            FAMILY_SCREENS.flatMap(({ sections }) => sections).sort()
        ).toEqual(Object.keys(family).sort());
    });
});

describe('followContact', () => {
    const after = { ...family.contact, phone: '(304) 555-0199' };

    it("changes the parent's own guardian entry too", () => {
        expect(followContact(family.contact, after, family.guardians)).toEqual([
            { ...family.guardians[0], name: 'Robin Alder', phone: after.phone },
        ]);
    });

    it('leaves a different phone and other people alone', () => {
        const sam = { ...family.guardians[0], name: 'Sam Finch' };
        expect(followContact(family.contact, after, [sam])).toBeUndefined();
        const work = { ...family.guardians[0], phone: '(304) 555-0111' };
        expect(followContact(family.contact, after, [work])).toBeUndefined();
    });
});

it('formats a phone number only when it is complete', () => {
    expect(formatPhone('3045550142')).toBe('(304) 555-0142');
    expect(formatPhone('1 304.555.0142')).toBe('(304) 555-0142');
    expect(formatPhone('304555')).toBe('304555');
    expect(formatPhone('+44 20 7946 0000')).toBe('+44 20 7946 0000');
});

it('describes what is on file', () => {
    expect(describeSection('address', family)).toEqual([
        '12 Sample St',
        'Morgantown, WV 26505',
    ]);
    expect(describeSection('insurance', family)).toEqual([
        'No health insurance',
    ]);
    expect(describeSection('pickup', family)).toEqual([
        'Code word: heron',
        'May, Aunt, (304)\u00a0555\u20110117',
    ]);
    expect(describeSection('doctor', {})).toEqual([]);
});
