import type { ChildDetails } from '../models/child.interface';
import { checkChild } from './check-child';

const child: ChildDetails = {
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
    livesWith: [{ name: 'Robin Alder', lives: false }],
    health: {
        hasLifeThreateningAllergy: true,
        allergies: 'Bees. Use the EpiPen, then call 911.',
        medications: [{ name: 'EpiPen', dosage: '0.15 mg', doctor: 'Dr. S' }],
        mayGiveMedication: true,
        heightFeet: 4,
        heightInches: 0,
        weightPounds: 61.5,
        medicalNotes: '',
    },
    outdoors: {
        sunscreen: true,
        naturalBugSpray: false,
        deetBugSpray: false,
        photos: 'yesNoName',
    },
};
const fields = (changes: unknown) =>
    checkChild(changes).problems.map(({ field }) => field);
const dayProblem = (birthDate: string) =>
    checkChild({ basics: { ...child.basics, birthDate } }).problems[0]?.message;

describe('checkChild', () => {
    it('keeps good answers as they are', () => {
        expect(checkChild(child)).toEqual({ changes: child, problems: [] });
    });

    it('turns typed numbers and dates into stored ones', () => {
        const { changes, problems } = checkChild({
            basics: { ...child.basics, birthDate: '2016-6-5' },
            health: {
                ...child.health,
                heightFeet: '4',
                heightInches: ' 0 ',
                weightPounds: '61.5',
            },
        });
        expect(problems).toEqual([]);
        expect(changes.basics?.birthDate).toBe('2016-06-05');
        expect(changes.health).toEqual(child.health);
    });

    it('never fills in a health or permission answer nobody gave', () => {
        expect(fields({ health: {}, outdoors: {} })).toEqual([
            'health.hasLifeThreateningAllergy',
            'health.mayGiveMedication',
            'health.heightFeet',
            'health.heightInches',
            'health.weightPounds',
            'outdoors.sunscreen',
            'outdoors.naturalBugSpray',
            'outdoors.deetBugSpray',
            'outdoors.photos',
        ]);
        expect(
            fields({ health: { ...child.health, mayGiveMedication: 'Yes' } })
        ).toEqual(['health.mayGiveMedication']);
    });

    it('refuses days that do not exist or have not happened', () => {
        expect(dayProblem('--')).toBe('Enter the month, day and year');
        expect(dayProblem('2016-6-')).toBe('Enter the month, day and year');
        expect(dayProblem('2015-2-29')).toMatch('real date');
        expect(dayProblem('2016-13-1')).toMatch('real date');
        expect(dayProblem('16-6-15')).toMatch('real date');
        expect(dayProblem('2999-1-1')).toBe('Check the year');
        expect(dayProblem('2016-2-29')).toBeUndefined();
    });

    it('asks for every part of a medication', () => {
        expect(
            fields({
                health: { ...child.health, medications: [{ name: 'Inhaler' }] },
            })
        ).toEqual([
            'health.medications.0.dosage',
            'health.medications.0.doctor',
        ]);
    });

    it('drops anything it does not know', () => {
        expect(
            checkChild({
                completed_units: [],
                basics: { ...child.basics, id: 'x' },
            }).changes
        ).toEqual({ basics: child.basics });
    });
});
