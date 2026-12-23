import type { ChildDetails, FamilyChild } from '@sol/student/domain';
import { findProblems, finishAnswers, isDone, writeAnswer } from './answers';
import {
    childScreens,
    describeChild,
    sameAs,
    startChildAnswers,
} from './child-screens';

const details: ChildDetails = {
    basics: {
        firstName: 'Juniper',
        lastName: 'Alder',
        birthDate: '2016-06-15',
    },
    about: {
        pronouns: 'she/her',
        school: 'Sample Elementary',
        tshirtSize: 'S',
        email: '',
        phone: '',
        notes: '',
    },
    livesWith: [{ name: 'Robin Alder', lives: true }],
    health: {
        hasLifeThreateningAllergy: true,
        allergies: 'Bees',
        medications: [{ name: 'EpiPen', dosage: '0.15 mg', doctor: 'Dr. S' }],
        mayGiveMedication: true,
        heightFeet: 4,
        heightInches: 0,
        weightPounds: 61,
        medicalNotes: '',
    },
    outdoors: {
        sunscreen: true,
        naturalBugSpray: true,
        deetBugSpray: false,
        photos: 'yesNoName',
    },
};
const child = (
    firstName: string,
    known: FamilyChild['details'] = {}
): FamilyChild => ({
    id: firstName.toLowerCase(),
    firstName,
    lastName: 'Alder',
    isNew: false,
    isReviewDue: false,
    enrolledClassIds: [],
    signedSemesterIds: [],
    different: {},
    details: known,
});
const juniper = child('Juniper', details);
const wren = child('Wren', {
    basics: { ...details.basics, firstName: 'Wren' },
});
const screen = (of: FamilyChild, id: string) =>
    childScreens(of).find((s) => s.id === id)!;

describe('child screens', () => {
    it.each(['about', 'health', 'outdoors'])(
        'show %s as done, and save it back unchanged',
        (id) => {
            const about = screen(juniper, id);
            const answers = startChildAnswers(about, details);
            expect(isDone(about, details)).toBe(true);
            expect(findProblems(about, answers)).toEqual([]);
            expect(details).toMatchObject(finishAnswers(about, answers));
        }
    );

    it('never start a new child with a health or permission answer', () => {
        for (const id of ['health', 'outdoors']) {
            const blank = screen(wren, id);
            const answers = startChildAnswers(blank, wren.details);
            const unanswered = findProblems(blank, answers).map((p) => p.field);
            const choices = blank.parts.flatMap((part) =>
                part.type === 'choice' ? [part.question.path] : []
            );
            expect(unanswered).toEqual(expect.arrayContaining(choices));
        }
    });

    it('ask about each guardian, and not at all before there are any', () => {
        const asks = (of: FamilyChild) =>
            screen(of, 'about').parts.filter(
                (part) =>
                    part.type === 'choice' &&
                    part.question.path.startsWith('livesWith')
            ).length;
        expect(asks(wren)).toBe(0);
        const two = {
            ...details,
            livesWith: [...details.livesWith, { name: 'Sam Rowan' }],
        };
        expect(asks(child('Juniper', two))).toBe(2);
        expect(isDone(screen(child('Juniper', two), 'about'), two)).toBe(false);
    });

    it('offer what siblings share, but never health', () => {
        const offer = (id: string, of = wren) =>
            sameAs(screen(of, id), of, [juniper, wren]);
        expect(offer('outdoors')).toEqual({
            label: 'Same answers as Juniper',
            answers: { outdoors: details.outdoors },
        });
        expect(offer('about')?.answers).toEqual({
            about: { school: 'Sample Elementary' },
        });
        expect(offer('health')).toBeUndefined();
        expect(offer('outdoors', juniper)).toBeUndefined();
    });

    it('keep a medication that was half filled in as a mistake', () => {
        const health = screen(juniper, 'health');
        const answers = writeAnswer(
            startChildAnswers(health, details),
            'health.medications.0.dosage',
            ' '
        );
        expect(findProblems(health, answers).map((p) => p.field)).toEqual([
            'health.medications.0.dosage',
        ]);
    });

    it('sum up what is on file', () => {
        expect(describeChild('about', details)[0]).toBe('Born June 15, 2016');
        expect(describeChild('health', details)).toEqual([
            'Life-threatening allergy',
            'Bees',
            'EpiPen, 0.15 mg',
            'Staff may give medication',
        ]);
        expect(describeChild('outdoors', details)).toEqual([
            'Sunscreen: yes',
            'Bug spray: natural',
            'Photos: yes, without a name',
        ]);
    });
});
