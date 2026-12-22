import type {
    ChildDetails,
    MedicationAuthorization,
} from '@sol/student/domain';
import {
    describeLivesWith,
    readChild,
    toDay,
    writeChild,
} from './child-sections';
import type { StoredStudent } from './family-sections';

const robin = {
    name: 'Robin Alder',
    relationship: 'Mother',
    phone: '304-555-0142',
    email: 'robin@example.com',
};
const health: ChildDetails['health'] = {
    hasLifeThreateningAllergy: true,
    allergies: 'Bees',
    medications: [{ name: 'EpiPen', dosage: '0.15 mg', doctor: 'Dr. S' }],
    mayGiveMedication: true,
    heightFeet: 4,
    heightInches: 0,
    weightPounds: 61,
    medicalNotes: 'Wears glasses',
};
const blank: StoredStudent = { id: 'juniper' };
const roundTrip = (changes: Partial<ChildDetails>, student = blank) =>
    readChild({ ...student, ...writeChild(changes, student, [robin]) }, [
        robin,
    ]);

describe("a child's record", () => {
    it.each([
        health,
        {
            ...health,
            hasLifeThreateningAllergy: false,
            mayGiveMedication: false,
            medications: [],
        },
    ])('gives back every health answer that was saved', (answers) => {
        expect(roundTrip({ health: answers }).health).toEqual(answers);
    });

    it.each(['yes', 'yesNoName', 'no'] as const)(
        'gives back outdoors answers with photos "%s"',
        (photos) => {
            const outdoors = {
                sunscreen: true,
                naturalBugSpray: false,
                deetBugSpray: false,
                photos,
            };
            expect(roundTrip({ outdoors }).outdoors).toEqual(outdoors);
        }
    );

    it('leaves out answers nobody gave instead of guessing "no"', () => {
        expect(readChild(blank, undefined)).toEqual({});
    });

    it('reads medication permission as the current enrollment saves it', () => {
        const read = (value: MedicationAuthorization | undefined) =>
            readChild(
                {
                    ...blank,
                    authorized_to_administer_meds: value,
                },
                undefined
            ).health?.mayGiveMedication;
        expect(read('Yes')).toBe(true);
        expect(read('No')).toBe(false);
        expect(read(true)).toBe(true);
        expect(read(false)).toBe(false);
        expect(read(undefined)).toBeUndefined();
        expect(writeChild({ health }, blank, undefined)).toMatchObject({
            authorized_to_administer_meds: 'Yes',
        });
    });

    it('changes only the sections it was given', () => {
        expect(
            Object.keys(
                writeChild(
                    {
                        outdoors: {
                            sunscreen: true,
                            naturalBugSpray: true,
                            deetBugSpray: true,
                            photos: 'no',
                        },
                    },
                    blank,
                    undefined
                )
            ).sort()
        ).toEqual([
            'ok_deet_bugspray',
            'ok_natural_bugspray',
            'ok_sunscreen',
            'ok_to_photograph',
            'ok_use_name_photographs',
        ]);
    });

    it("answers for each guardian, and keeps the child's own guardians", () => {
        const own: StoredStudent = {
            ...blank,
            guardians: [
                {
                    first_name: 'Sam Rowan',
                    last_name: '',
                    relationship: 'Father',
                    phone: '1',
                    email: 's@example.com',
                },
            ],
        };
        expect(readChild(own, [robin]).livesWith).toEqual([
            { name: 'Sam Rowan', lives: undefined },
        ]);
        expect(
            writeChild(
                { livesWith: [{ name: 'sam rowan', lives: false }] },
                own,
                [robin]
            ).guardians
        ).toEqual([{ ...own.guardians![0], resides_with_student: false }]);
    });

    it('asks again only about a guardian it does not know', () => {
        expect(
            describeLivesWith(
                [{ name: 'Robin Alder', lives: true }],
                [robin, { ...robin, name: 'Sam Rowan' }]
            )
        ).toEqual([
            { name: 'Robin Alder', lives: true },
            { name: 'Sam Rowan', lives: undefined },
        ]);
    });

    it('reads the same birthday however it was stored', () => {
        for (const stored of [
            '2016-06-15',
            '2016-06-15T00:00:00.000Z',
            '2016-06-15T04:00:00.000Z',
            '2016-06-15T07:00:00.000Z',
            '2016-06-15T12:00:00.000Z',
        ]) {
            expect(toDay(stored)).toBe('2016-06-15');
        }
        expect(toDay('2016-01-15T05:00:00.000Z')).toBe('2016-01-15');
        expect(toDay('soon')).toBeUndefined();
        expect(toDay(undefined)).toBeUndefined();
    });

    it("rewrites a birthday only when it's a different day", () => {
        const basics = {
            firstName: 'Juniper',
            lastName: 'Alder',
            birthDate: '2016-06-15',
        };
        const student = { ...blank, birth_date: '2016-06-15T04:00:00.000Z' };
        expect(writeChild({ basics }, student, undefined)).toEqual({
            first_name: 'Juniper',
            last_name: 'Alder',
        });
        expect(roundTrip({ basics }).basics).toEqual(basics);
    });
});
