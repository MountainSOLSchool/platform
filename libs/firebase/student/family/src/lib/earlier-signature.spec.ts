import type { ChildAnswers } from '@sol/student/domain';
import { fingerprintOf, semestersStillSigned } from './earlier-signature';

const details: ChildAnswers = {
    basics: { firstName: 'Fern', lastName: 'Alder', birthDate: '2018-03-09' },
    about: { school: 'Sample Elementary' },
    health: {
        hasLifeThreateningAllergy: true,
        allergies: 'Bees',
        medications: [{ name: 'EpiPen', dosage: '0.15 mg', doctor: 'Dr. S' }],
        heightInches: 0,
        medicalNotes: '',
    },
};
const permissions = [
    { id: 'medical' as const, version: 1 },
    { id: 'liability' as const, version: 1 },
];
const earlier = {
    signedAt: '2026-12-01T12:00:00.000Z',
    permissions,
    fingerprint: fingerprintOf(details),
    semesterIds: ['winter'],
};
const signed = (
    changes: ChildAnswers = {},
    wording: typeof permissions = permissions
) => semestersStillSigned(earlier, { ...details, ...changes }, wording);

describe('an earlier signature', () => {
    it('counts for the semesters it was for', () => {
        expect(signed()).toEqual(['winter']);
        expect(semestersStillSigned(undefined, details, permissions)).toEqual(
            []
        );
    });

    it('is the same however the answers are stored', () => {
        const { medicalNotes: _, ...health } = details.health ?? {};
        const reordered = Object.fromEntries(Object.entries(health).reverse());
        expect(signed({ health: reordered })).toEqual(['winter']);
        expect(signed({ about: { school: 'Another' } })).toEqual(['winter']);
    });

    it.each([
        ['health', { health: { ...details.health, allergies: 'Wasps' } }],
        ['a cleared answer', { health: { ...details.health, allergies: '' } }],
        ['a medication', { health: { ...details.health, medications: [] } }],
        ['the name', { basics: { ...details.basics, firstName: 'Fir' } }],
    ])('stops counting after a change to %s', (_, changes) => {
        expect(signed(changes)).toEqual([]);
    });

    it('stops counting when the wording changes', () => {
        expect(
            signed({}, [permissions[0], { id: 'liability', version: 2 }])
        ).toEqual([]);
    });
});
