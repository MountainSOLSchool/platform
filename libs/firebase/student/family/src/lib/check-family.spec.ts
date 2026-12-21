import { checkFamily } from './check-family';

const person = {
    name: 'May Alder',
    relationship: 'Aunt',
    phone: '(304) 555-0117',
};
const fieldsOf = (changes: unknown) =>
    checkFamily(changes).problems.map(({ field }) => field);

describe('checkFamily', () => {
    it('trims, and drops anything that is not a known field', () => {
        expect(
            checkFamily({
                doctor: {
                    name: ' Dr. Sample ',
                    phone: '304-555-0190',
                    has_life_threatening_allergies: false,
                },
                completed_units: [],
            })
        ).toEqual({
            changes: { doctor: { name: 'Dr. Sample', phone: '304-555-0190' } },
            problems: [],
        });
    });

    it('checks only the sections that were sent', () => {
        expect(fieldsOf({ emergencyContacts: [person, person] })).toEqual([]);
    });

    it('points at each field that needs fixing', () => {
        expect(
            fieldsOf({
                contact: {
                    firstName: 'Robin',
                    lastName: ' ',
                    email: 'robin@',
                    phone: '555-0142',
                },
                guardians: [],
                pickup: { codeWord: 'x', people: [{ ...person, name: '' }] },
                emergencyContacts: [person],
            })
        ).toEqual([
            'contact.lastName',
            'contact.email',
            'contact.phone',
            'guardians',
            'pickup.people.0.name',
            'emergencyContacts',
        ]);
    });

    it('needs no company or number from a family without insurance', () => {
        expect(
            checkFamily({
                insurance: { isInsured: false, company: 'Old', memberId: '1' },
            })
        ).toEqual({
            changes: {
                insurance: { isInsured: false, company: '', memberId: '' },
            },
            problems: [],
        });
        expect(fieldsOf({ insurance: { isInsured: true } })).toEqual([
            'insurance.company',
            'insurance.memberId',
        ]);
        expect(fieldsOf({ insurance: {} })).toEqual(['insurance.isInsured']);
    });

    it.each([undefined, null, 'text', [], 4])('survives %p', (changes) => {
        expect(checkFamily(changes)).toEqual({ changes: {}, problems: [] });
    });

    it.each([null, 'text', []])('explains a section that is %p', (contact) => {
        expect(fieldsOf({ contact })).toHaveLength(4);
    });
});
