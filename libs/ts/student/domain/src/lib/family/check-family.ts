import type { Family, FamilyPerson } from '../models/family.interface';
import { asFields, Checks, FamilyProblem, Fields } from './checks';

/**
 * Copies the known fields out, trimmed, and lists what's wrong. The page uses
 * it while a parent types; the server uses it again, so nothing else in a
 * request can reach a child's record.
 */
export function checkFamily(changes: unknown): {
    changes: Partial<Family>;
    problems: Array<FamilyProblem>;
} {
    const checks = new Checks();
    const input = asFields(changes);
    const has = (section: keyof Family) => input[section] !== undefined;
    const person = (fields: Fields, path: string): FamilyPerson => ({
        name: checks.text(fields, 'name', path),
        relationship: checks.text(fields, 'relationship', path),
        phone: checks.phone(fields, 'phone', path),
    });

    const checked: Partial<Family> = {};
    if (has('contact')) {
        const fields = asFields(input['contact']);
        checked.contact = {
            firstName: checks.text(fields, 'firstName', 'contact'),
            lastName: checks.text(fields, 'lastName', 'contact'),
            email: checks.email(fields, 'email', 'contact'),
            phone: checks.phone(fields, 'phone', 'contact'),
        };
    }
    if (has('address')) {
        const fields = asFields(input['address']);
        checked.address = {
            street: checks.text(fields, 'street', 'address'),
            city: checks.text(fields, 'city', 'address'),
            state: checks.text(fields, 'state', 'address'),
            zip: checks.text(fields, 'zip', 'address'),
        };
    }
    if (has('guardians')) {
        checked.guardians = checks.list(
            input['guardians'],
            'guardians',
            1,
            (fields, path) => ({
                ...person(fields, path),
                email: checks.email(fields, 'email', path),
            })
        );
    }
    if (has('pickup')) {
        const fields = asFields(input['pickup']);
        checked.pickup = {
            codeWord: checks.text(fields, 'codeWord', 'pickup'),
            people: checks.list(fields['people'], 'pickup.people', 0, person),
        };
    }
    if (has('emergencyContacts')) {
        checked.emergencyContacts = checks.list(
            input['emergencyContacts'],
            'emergencyContacts',
            2,
            person
        );
    }
    if (has('doctor')) {
        const fields = asFields(input['doctor']);
        checked.doctor = {
            name: checks.text(fields, 'name', 'doctor'),
            phone: checks.phone(fields, 'phone', 'doctor'),
        };
    }
    if (has('insurance')) {
        const fields = asFields(input['insurance']);
        const isInsured = checks.yesOrNo(fields, 'isInsured', 'insurance');
        checked.insurance = {
            isInsured,
            company: isInsured
                ? checks.text(fields, 'company', 'insurance')
                : '',
            memberId: isInsured
                ? checks.text(fields, 'memberId', 'insurance')
                : '',
        };
    }
    return { changes: checked, problems: checks.problems };
}
