import {
    checkFamily,
    Family,
    FamilyGuardian,
    FamilyPerson,
    FamilyProblem,
    FamilySection,
} from '@sol/student/domain';
import { FamilyScreen, PeopleQuestion } from './family-screens';

/** A screen's answers while they're being typed: maybe blank, maybe wrong. */
export type Answers = { [S in FamilySection]?: unknown };

type Node = Record<string, unknown>;

const BLANK_PERSON = { name: '', relationship: '', phone: '' };

export function readAnswer(answers: Answers, path: string): unknown {
    return path
        .split('.')
        .reduce<unknown>(
            (node, key) => (node as Node | undefined)?.[key],
            answers
        );
}

export function writeAnswer(
    answers: Answers,
    path: string,
    value: unknown
): Answers {
    const [key, ...rest] = path.split('.');
    const write = (
        node: unknown,
        name: string,
        keys: Array<string>
    ): unknown => {
        const next =
            keys.length === 0
                ? value
                : write((node as Node)?.[name], keys[0], keys.slice(1));
        return Array.isArray(node)
            ? node.map((item, index) => (String(index) === name ? next : item))
            : { ...(node as Node), [name]: next };
    };
    return write(answers, key, rest) as Answers;
}

export const peopleAt = (answers: Answers, path: string): Array<unknown> =>
    (readAnswer(answers, path) as Array<unknown> | undefined) ?? [];

const peopleQuestions = (screen: FamilyScreen): Array<PeopleQuestion> =>
    screen.parts.flatMap((part) =>
        part.type === 'people' ? [part.question] : []
    );

/** What to show first: saved details, or blanks with anything we already know. */
export function startAnswers(
    screen: FamilyScreen,
    family: Partial<Family>,
    accountEmail: string
): Answers {
    const { contact } = family;
    const blanks: Answers = {
        contact: {
            firstName: '',
            lastName: '',
            email: accountEmail,
            phone: '',
        },
        address: { street: '', city: '', state: '', zip: '' },
        guardians: [
            {
                name: contact ? `${contact.firstName} ${contact.lastName}` : '',
                relationship: '',
                phone: contact?.phone ?? '',
                email: contact?.email ?? '',
            },
        ],
        emergencyContacts: [],
        pickup: { codeWord: '', people: [] },
        doctor: { name: '', phone: '' },
        insurance: { company: '', memberId: '' },
    };
    const answers: Answers = Object.fromEntries(
        screen.sections.map((section) => [
            section,
            family[section] ?? blanks[section],
        ])
    );
    return peopleQuestions(screen).reduce((padded, { path, fewest }) => {
        const people = peopleAt(padded, path);
        const missing = Math.max(0, fewest - people.length);
        return writeAnswer(padded, path, [
            ...people,
            ...Array.from({ length: missing }, () => BLANK_PERSON),
        ]);
    }, answers);
}

export const addPerson = (
    answers: Answers,
    path: string,
    person: Partial<FamilyPerson> = {}
): Answers =>
    writeAnswer(answers, path, [
        ...peopleAt(answers, path),
        { ...BLANK_PERSON, ...person },
    ]);

export const removePerson = (
    answers: Answers,
    path: string,
    index: number
): Answers =>
    writeAnswer(
        answers,
        path,
        peopleAt(answers, path).filter((_, i) => i !== index)
    );

const isBlank = (person: unknown): boolean =>
    Object.values(person as Node).every((value) => !String(value ?? '').trim());

/** An extra person added and then left blank counts as not added. */
const isLeftBlank = (
    answers: Answers,
    { path, fewest }: PeopleQuestion,
    index: number
): boolean => index >= fewest && isBlank(peopleAt(answers, path)[index]);

export function findProblems(
    screen: FamilyScreen,
    answers: Answers
): Array<FamilyProblem> {
    const questions = peopleQuestions(screen);
    return checkFamily(answers).problems.filter(
        ({ field }) =>
            !questions.some((question) => {
                const [, index] =
                    field.match(new RegExp(`^${question.path}\\.(\\d+)\\.`)) ??
                    [];
                return !!index && isLeftBlank(answers, question, Number(index));
            })
    );
}

/** The answers to save. Call only when there are no problems. */
export function finishAnswers(
    screen: FamilyScreen,
    answers: Answers
): Partial<Family> {
    const filled = peopleQuestions(screen).reduce(
        (kept, question) =>
            writeAnswer(
                kept,
                question.path,
                peopleAt(answers, question.path).filter(
                    (_, index) => !isLeftBlank(answers, question, index)
                )
            ),
        answers
    );
    return checkFamily(filled).changes;
}

export const isDone = (
    screen: FamilyScreen,
    family: Partial<Family>
): boolean =>
    screen.sections.every((section) => family[section] !== undefined) &&
    findProblems(
        screen,
        Object.fromEntries(screen.sections.map((s) => [s, family[s]]))
    ).length === 0;

const same = (a: string, b: string) =>
    !!a.trim() && a.trim().toLowerCase() === b.trim().toLowerCase();

const digitsOf = (phone: string) => phone.replace(/\D/g, '');

/**
 * The parent is usually also a guardian. When their own details change, change
 * them there too, so they don't have to notice and type it again.
 */
export function followContact(
    before: Family['contact'] | undefined,
    after: Family['contact'],
    guardians: Array<FamilyGuardian> | undefined
): Array<FamilyGuardian> | undefined {
    if (!before || !guardians) return undefined;
    const oldName = `${before.firstName} ${before.lastName}`;
    const index = guardians.findIndex(({ name }) => same(name, oldName));
    if (index < 0) return undefined;
    const guardian = guardians[index];
    const updated: FamilyGuardian = {
        ...guardian,
        name: `${after.firstName} ${after.lastName}`,
        // Only what matched before: a guardian can list another phone on purpose.
        ...(digitsOf(guardian.phone) === digitsOf(before.phone) && {
            phone: after.phone,
        }),
        ...(same(guardian.email, before.email) && { email: after.email }),
    };
    return JSON.stringify(updated) === JSON.stringify(guardian)
        ? undefined
        : guardians.map((other, i) => (i === index ? updated : other));
}

export function formatPhone(value: string): string {
    const digits = value.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
    return digits.length === 10
        ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
        : value;
}

/** Spaces and hyphens that keep a phone number on one line. */
const unbroken = (phone: string) =>
    phone.replace(/ /g, '\u00a0').replace(/-/g, '\u2011');

const describePerson = ({ name, relationship, phone }: FamilyPerson) =>
    [name, relationship, unbroken(phone)].filter(Boolean).join(', ');

/** A saved section in a few short lines. */
export function describeSection<S extends FamilySection>(
    section: S,
    family: Partial<Family>
): Array<string> {
    const { contact, address, pickup, doctor, insurance } = family;
    switch (section) {
        case 'contact':
            return contact
                ? [
                      `${contact.firstName} ${contact.lastName}`.trim(),
                      contact.email,
                      contact.phone,
                  ]
                : [];
        case 'address':
            return address
                ? [
                      address.street,
                      `${address.city}, ${address.state} ${address.zip}`,
                  ]
                : [];
        case 'guardians':
            return (family.guardians ?? []).map(describePerson);
        case 'emergencyContacts':
            return (family.emergencyContacts ?? []).map(describePerson);
        case 'pickup':
            return pickup
                ? [
                      `Code word: ${pickup.codeWord}`,
                      ...(pickup.people.length > 0
                          ? pickup.people.map(describePerson)
                          : ['No one else may pick up']),
                  ]
                : [];
        case 'doctor':
            return doctor
                ? [[doctor.name, unbroken(doctor.phone)].join(', ')]
                : [];
        case 'insurance':
            return insurance
                ? [
                      insurance.isInsured
                          ? `${insurance.company}, member ID ${insurance.memberId}`
                          : 'No health insurance',
                  ]
                : [];
        default:
            return [];
    }
}
