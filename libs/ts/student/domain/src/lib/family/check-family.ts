import type { Family, FamilyPerson } from '../models/family.interface';

/** Where the problem is, like `guardians.0.phone`, and what to do about it. */
export interface FamilyProblem {
    field: string;
    message: string;
}

const LONGEST = 200;
const MOST_PEOPLE = 10;

type Fields = Record<string, unknown>;

/**
 * Copies the known fields out, trimmed, and lists what's wrong. The page uses
 * it while a parent types; the server uses it again, so nothing else in a
 * request can reach a child's record.
 */
export function checkFamily(changes: unknown): {
    changes: Partial<Family>;
    problems: Array<FamilyProblem>;
} {
    const problems: Array<FamilyProblem> = [];
    const input = asFields(changes);
    const has = (section: keyof Family) => input[section] !== undefined;

    const text = (
        fields: Fields,
        key: string,
        path: string,
        isRequired = true
    ): string => {
        const value = fields[key];
        const trimmed = typeof value === 'string' ? value.trim() : '';
        const field = `${path}.${key}`;
        if (!trimmed && isRequired) {
            problems.push({ field, message: 'Enter this to continue' });
        } else if (trimmed.length > LONGEST) {
            problems.push({
                field,
                message: `Use ${LONGEST} characters or fewer`,
            });
        }
        return trimmed;
    };
    const phone = (fields: Fields, key: string, path: string): string => {
        const value = text(fields, key, path);
        const count = value.replace(/\D/g, '').length;
        if (value && (count < 10 || count > 15)) {
            problems.push({
                field: `${path}.${key}`,
                message: 'Enter a phone number with its area code',
            });
        }
        return value;
    };
    const email = (fields: Fields, key: string, path: string): string => {
        const value = text(fields, key, path);
        if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            problems.push({
                field: `${path}.${key}`,
                message: 'Enter an email like name@example.com',
            });
        }
        return value;
    };
    const person = (fields: Fields, path: string): FamilyPerson => ({
        name: text(fields, 'name', path),
        relationship: text(fields, 'relationship', path),
        phone: phone(fields, 'phone', path),
    });
    const people = <T>(
        value: unknown,
        path: string,
        fewest: number,
        read: (fields: Fields, path: string) => T
    ): Array<T> => {
        const list = Array.isArray(value) ? value : [];
        if (list.length < fewest) {
            problems.push({
                field: path,
                message: `Add at least ${fewest === 1 ? 'one person' : `${fewest} people`}`,
            });
        }
        if (list.length > MOST_PEOPLE) {
            problems.push({
                field: path,
                message: `Add ${MOST_PEOPLE} people or fewer`,
            });
            return [];
        }
        return list.map((item, index) =>
            read(asFields(item), `${path}.${index}`)
        );
    };

    const checked: Partial<Family> = {};
    if (has('contact')) {
        const fields = asFields(input['contact']);
        checked.contact = {
            firstName: text(fields, 'firstName', 'contact'),
            lastName: text(fields, 'lastName', 'contact'),
            email: email(fields, 'email', 'contact'),
            phone: phone(fields, 'phone', 'contact'),
        };
    }
    if (has('address')) {
        const fields = asFields(input['address']);
        checked.address = {
            street: text(fields, 'street', 'address'),
            city: text(fields, 'city', 'address'),
            state: text(fields, 'state', 'address'),
            zip: text(fields, 'zip', 'address'),
        };
    }
    if (has('guardians')) {
        checked.guardians = people(
            input['guardians'],
            'guardians',
            1,
            (fields, path) => ({
                ...person(fields, path),
                email: email(fields, 'email', path),
            })
        );
    }
    if (has('pickup')) {
        const fields = asFields(input['pickup']);
        checked.pickup = {
            codeWord: text(fields, 'codeWord', 'pickup'),
            people: people(fields['people'], 'pickup.people', 0, person),
        };
    }
    if (has('emergencyContacts')) {
        checked.emergencyContacts = people(
            input['emergencyContacts'],
            'emergencyContacts',
            2,
            person
        );
    }
    if (has('doctor')) {
        const fields = asFields(input['doctor']);
        checked.doctor = {
            name: text(fields, 'name', 'doctor'),
            phone: phone(fields, 'phone', 'doctor'),
        };
    }
    if (has('insurance')) {
        const fields = asFields(input['insurance']);
        const { isInsured } = fields;
        if (typeof isInsured !== 'boolean') {
            problems.push({
                field: 'insurance.isInsured',
                message: 'Choose one',
            });
        }
        checked.insurance = {
            isInsured: isInsured === true,
            company:
                isInsured === true ? text(fields, 'company', 'insurance') : '',
            memberId:
                isInsured === true ? text(fields, 'memberId', 'insurance') : '',
        };
    }
    return { changes: checked, problems };
}

const asFields = (value: unknown): Fields =>
    value && typeof value === 'object' ? (value as Fields) : {};
