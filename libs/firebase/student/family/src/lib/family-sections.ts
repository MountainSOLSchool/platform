import type {
    ContactDbEntry,
    Family,
    FamilyPerson,
    FamilySection,
    StudentDbEntry,
} from '@sol/student/domain';

/** Old records can be missing any field. */
export type StoredStudent = Partial<StudentDbEntry> & { id: string };

interface SectionMapping<S extends FamilySection> {
    /** The section as this child has it, or nothing if it was never filled in. */
    read(student: StoredStudent): Family[S] | undefined;
    /** The fields to change on this child. */
    write(value: Family[S], student?: StoredStudent): Partial<StudentDbEntry>;
}

const orNothing = <T extends object>(value: T): T | undefined =>
    Object.values(value).some((field) => field !== '') ? value : undefined;

const toPerson = (contact: ContactDbEntry): FamilyPerson => ({
    name: contact.first_name ?? '',
    relationship: contact.relationship ?? '',
    phone: contact.phone ?? '',
});

const toContact = (person: FamilyPerson): ContactDbEntry => ({
    first_name: person.name,
    last_name: '',
    relationship: person.relationship,
    phone: person.phone,
    email: '',
});

export const toGuardianContact = (
    guardian: Family['guardians'][number]
): ContactDbEntry => ({ ...toContact(guardian), email: guardian.email });

const letters = (text: string | undefined) =>
    (text ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
export const isSameText = (
    a: string | undefined,
    b: string | undefined
): boolean => letters(a) === letters(b);
const digits = (text: string | undefined) => (text ?? '').replace(/\D/g, '');

export const SECTIONS: { [S in FamilySection]: SectionMapping<S> } = {
    contact: {
        read: (student) =>
            orNothing({
                firstName: student.primary_first_name ?? '',
                lastName: student.primary_last_name ?? '',
                email: student.primary_email ?? '',
                phone: student.primary_phone ?? '',
            }),
        write: ({ firstName, lastName, email, phone }) => ({
            primary_first_name: firstName,
            primary_last_name: lastName,
            primary_email: email,
            primary_phone: phone,
        }),
    },
    address: {
        read: (student) =>
            orNothing({
                street: student.student_address ?? '',
                city: student.student_city ?? '',
                state: student.student_state ?? '',
                zip: student.student_zip ?? '',
            }),
        write: ({ street, city, state, zip }) => ({
            student_address: street,
            student_city: city,
            student_state: state,
            student_zip: zip,
        }),
    },
    guardians: {
        read: (student) =>
            student.guardians?.length
                ? student.guardians.map((guardian) => ({
                      ...toPerson(guardian),
                      email: guardian.email ?? '',
                  }))
                : undefined,
        write: (guardians, student) => ({
            guardians: guardians.map((guardian) => ({
                ...toGuardianContact(guardian),
                resides_with_student: livesWith(guardian, student),
            })),
        }),
    },
    pickup: {
        read: (student) =>
            student.code_word || student.authorized_pick_up_contacts?.length
                ? {
                      codeWord: student.code_word ?? '',
                      people: (student.authorized_pick_up_contacts ?? []).map(
                          toPerson
                      ),
                  }
                : undefined,
        write: ({ codeWord, people }) => ({
            code_word: codeWord,
            authorized_pick_up_contacts: people.map(toContact),
        }),
    },
    emergencyContacts: {
        read: (student) =>
            student.emergency_contacts?.length
                ? student.emergency_contacts.map(toPerson)
                : undefined,
        write: (people) => ({ emergency_contacts: people.map(toContact) }),
    },
    doctor: {
        read: (student) =>
            orNothing({
                name: student.doctor ?? '',
                phone: student.doctor_phone ?? '',
            }),
        write: ({ name, phone }) => ({ doctor: name, doctor_phone: phone }),
    },
    insurance: {
        read: (student) => {
            const company = student.insurance_company ?? '';
            const memberId = student.insurance_id ?? '';
            if (student.does_not_have_insurance) {
                return { isInsured: false, company: '', memberId: '' };
            }
            return company || memberId
                ? { isInsured: true, company, memberId }
                : undefined;
        },
        write: ({ isInsured, company, memberId }) => ({
            does_not_have_insurance: !isInsured,
            insurance_company: isInsured ? company : '',
            insurance_id: isInsured ? memberId : '',
        }),
    },
};

export const SECTION_NAMES = Object.keys(SECTIONS) as Array<FamilySection>;

/**
 * Keep each child's own answer for a guardian we still recognize. Someone new
 * has no answer until the parent gives one.
 */
function livesWith(
    { name, email, phone }: Family['guardians'][number],
    student: StoredStudent | undefined
): boolean | undefined {
    const known = student?.guardians ?? [];
    return (
        known.find(
            (guardian) => letters(guardian.first_name) === letters(name)
        ) ??
        known.find(
            (guardian) =>
                (!!letters(email) &&
                    letters(guardian.email) === letters(email)) ||
                (!!digits(phone) && digits(guardian.phone) === digits(phone))
        )
    )?.resides_with_student;
}

/** Equal apart from capitals, spacing and phone punctuation. */
export function isSameSection<S extends FamilySection>(
    a: Family[S] | undefined,
    b: Family[S] | undefined
): boolean {
    return simplify(a) === simplify(b);
}

function simplify(section: unknown): string {
    // Sorted, because Firestore returns a stored section's keys in its own order.
    const plain = (value: unknown, key = ''): unknown =>
        Array.isArray(value)
            ? value.map((item) => plain(item))
            : value && typeof value === 'object'
              ? Object.entries(value)
                    .sort(([first], [second]) => (first < second ? -1 : 1))
                    .map(([name, field]) => [name, plain(field, name)])
              : typeof value === 'string'
                ? key === 'phone'
                    ? digits(value)
                    : letters(value)
                : value;
    return JSON.stringify(plain(section)) ?? '';
}
