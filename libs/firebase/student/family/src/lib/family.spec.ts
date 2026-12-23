import type { Family, StudentDbEntry } from '@sol/student/domain';
import { describeFamily, planStudentUpdates } from './family';
import { isSameSection, SECTIONS, StoredStudent } from './family-sections';

const contact = (name: string, overrides = {}) => ({
    first_name: name,
    // What the current enrollment writes for these contacts.
    last_name: 'string',
    relationship: 'Aunt',
    phone: '304-555-0100',
    email: '',
    ...overrides,
});

const child = (
    id: string,
    overrides: Partial<StudentDbEntry> = {}
): StoredStudent => ({
    id,
    first_name: id,
    last_name: 'Alder',
    primary_first_name: 'Robin',
    primary_last_name: 'Alder',
    primary_email: 'robin@example.com',
    primary_phone: '304-555-0142',
    student_address: '12 Sample St',
    student_city: 'Morgantown',
    student_state: 'WV',
    student_zip: '26505',
    guardians: [
        contact('Robin Alder', {
            email: 'robin@example.com',
            resides_with_student: true,
        }),
    ],
    code_word: 'salamander',
    authorized_pick_up_contacts: [contact('May')],
    emergency_contacts: [contact('May'), contact('Ben')],
    doctor: 'Dr. Sample',
    doctor_phone: '304-555-0190',
    insurance_company: 'Sample Health',
    insurance_id: 'S-1',
    ...overrides,
});

const newAddress = {
    street: '9 New Rd',
    city: 'Fairmont',
    state: 'WV',
    zip: '26554',
};

describe('describeFamily', () => {
    it('fills the family in from an existing child', () => {
        const { family, children } = describeFamily({}, [child('Juniper')]);
        expect(family).toEqual({
            contact: {
                firstName: 'Robin',
                lastName: 'Alder',
                email: 'robin@example.com',
                phone: '304-555-0142',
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
                    relationship: 'Aunt',
                    phone: '304-555-0100',
                    email: 'robin@example.com',
                },
            ],
            pickup: {
                codeWord: 'salamander',
                people: [
                    {
                        name: 'May',
                        relationship: 'Aunt',
                        phone: '304-555-0100',
                    },
                ],
            },
            emergencyContacts: [
                { name: 'May', relationship: 'Aunt', phone: '304-555-0100' },
                { name: 'Ben', relationship: 'Aunt', phone: '304-555-0100' },
            ],
            doctor: { name: 'Dr. Sample', phone: '304-555-0190' },
            insurance: {
                isInsured: true,
                company: 'Sample Health',
                memberId: 'S-1',
            },
        } satisfies Family);
        expect(children).toMatchObject([
            {
                id: 'Juniper',
                firstName: 'Juniper',
                lastName: 'Alder',
                isNew: false,
                different: {},
                details: { livesWith: [{ name: 'Robin Alder', lives: true }] },
            },
        ]);
    });

    it('uses the most recently reviewed child when siblings differ, and says who differs', () => {
        const { family, children } = describeFamily({}, [
            child('Juniper', {
                last_reviewed_student_info_timestamp: '2024-01-01',
            }),
            child('Wren', {
                last_reviewed_student_info_timestamp: '2026-01-01',
                student_address: '9 New Rd',
            }),
        ]);
        expect(family.address?.street).toBe('9 New Rd');
        expect(children.map(({ different }) => different)).toEqual([
            {
                address: {
                    street: '12 Sample St',
                    city: 'Morgantown',
                    state: 'WV',
                    zip: '26505',
                },
            },
            {},
        ]);
    });

    it("keeps the family's own version while a child still has it", () => {
        const stored = describeFamily({}, [child('Juniper')]).family;
        const { family, children } = describeFamily(stored, [
            child('Juniper'),
            child('Wren', {
                student_address: '9 New Rd',
                last_reviewed_student_info_timestamp: '2026-01-01',
            }),
        ]);
        expect(family.address?.street).toBe('12 Sample St');
        expect(Object.keys(children[1].different)).toEqual(['address']);
    });

    it('follows a change made in the current enrollment or by staff', () => {
        const stored = describeFamily({}, [child('Juniper')]).family;
        const { family, children } = describeFamily(stored, [
            child('Juniper', { student_address: '9 New Rd' }),
        ]);
        expect(family.address?.street).toBe('9 New Rd');
        expect(children[0].different).toEqual({});
    });

    it('holds details entered before there are children', () => {
        expect(describeFamily({ address: newAddress }, [])).toEqual({
            family: { address: newAddress },
            children: [],
        });
    });

    it('does not call a child with nothing filled in different', () => {
        const { children } = describeFamily({}, [
            child('Juniper'),
            { id: 'Wren', guardians: [], emergency_contacts: [] },
        ]);
        expect(children[1].different).toEqual({});
    });
});

describe('planStudentUpdates', () => {
    const students = [
        child('Juniper'),
        child('Wren', { authorized_pick_up_contacts: [contact('Grandpa')] }),
    ];
    const before = describeFamily({}, [students[0]]).family;

    it('updates every child who shares the detail, and nothing else on them', () => {
        const fields = {
            student_address: '9 New Rd',
            student_city: 'Fairmont',
            student_state: 'WV',
            student_zip: '26554',
        };
        expect(
            planStudentUpdates(before, { address: newAddress }, students, {})
        ).toEqual([
            { id: 'Juniper', fields },
            { id: 'Wren', fields },
        ]);
    });

    const pickup = { codeWord: 'heron', people: [] };

    it("leaves a child's different pickup people alone", () => {
        expect(
            planStudentUpdates(before, { pickup }, students, {}).map(
                ({ id }) => id
            )
        ).toEqual(['Juniper']);
    });

    it('changes them when the parent includes that child', () => {
        expect(
            planStudentUpdates(before, { pickup }, students, {
                pickup: ['Wren'],
            }).map(({ id }) => id)
        ).toEqual(['Juniper', 'Wren']);
    });

    it('includes a child only for the section the parent chose', () => {
        const [, wren] = planStudentUpdates(
            before,
            { pickup, address: newAddress },
            [
                students[0],
                child('Wren', {
                    authorized_pick_up_contacts: [contact('Grandpa')],
                    student_address: 'With Dad',
                }),
            ],
            { address: ['Wren'] }
        );
        expect(wren.fields).toEqual({
            student_address: '9 New Rd',
            student_city: 'Fairmont',
            student_state: 'WV',
            student_zip: '26554',
        });
    });

    it('changes nothing when nothing was sent', () => {
        expect(
            planStudentUpdates(before, {}, students, {
                pickup: ['Wren'],
            })
        ).toEqual([]);
    });
});

describe('sections', () => {
    it("keeps each child's own answer about living with a guardian", () => {
        const student = child('Wren', {
            guardians: [
                contact('Robin Alder', {
                    email: 'robin@example.com',
                    resides_with_student: false,
                }),
            ],
        });
        const { guardians } = SECTIONS.guardians.write(
            [
                // Renamed, but the same email.
                {
                    name: 'Robin Finch',
                    relationship: 'Parent',
                    phone: '304-555-0111',
                    email: 'Robin@example.com',
                },
                {
                    name: 'Sam Finch',
                    relationship: 'Parent',
                    phone: '304-555-0112',
                    email: 'sam@example.com',
                },
            ],
            student
        );
        expect(
            guardians?.map((guardian) => guardian.resides_with_student)
        ).toEqual([false, undefined]);
    });

    it('ignores capitals, spacing, phone punctuation and key order', () => {
        expect(
            isSameSection<'doctor'>(
                { name: 'Dr. Sample ', phone: '(304) 555-0190' },
                { phone: '304.555.0190', name: 'dr.  sample' }
            )
        ).toBe(true);
        expect(
            isSameSection<'doctor'>(
                { name: 'Dr. Sample', phone: '304-555-0190' },
                { name: 'Dr. Sample', phone: '304-555-0191' }
            )
        ).toBe(false);
    });

    it('keeps "no insurance" apart from "not answered"', () => {
        expect(SECTIONS.insurance.read({ id: 'a' })).toBeUndefined();
        expect(
            SECTIONS.insurance.read({ id: 'a', does_not_have_insurance: true })
        ).toEqual({ isInsured: false, company: '', memberId: '' });
    });

    it('gives back exactly what was written', () => {
        const { family } = describeFamily({}, [child('Juniper')]);
        for (const section of Object.keys(SECTIONS) as Array<keyof Family>) {
            const { read, write } = SECTIONS[section] as {
                read(student: StoredStudent): unknown;
                write(value: unknown): Partial<StudentDbEntry>;
            };
            expect(read({ id: 'new', ...write(family[section]) })).toEqual(
                family[section]
            );
        }
    });
});
