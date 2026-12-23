import type {
    ChildDetails,
    PhotoPermission,
    TshirtSize,
} from '../models/child.interface';
import { asFields, Checks, FamilyProblem } from './checks';

export const TSHIRT_SIZES: ReadonlyArray<TshirtSize> = [
    'XS',
    'S',
    'M',
    'L',
    'XL',
    '2XL',
];
const PHOTO_PERMISSIONS: ReadonlyArray<PhotoPermission> = [
    'yes',
    'yesNoName',
    'no',
];

/** `checkFamily` for one child: the same rules on the page and the server. */
export function checkChild(changes: unknown): {
    changes: Partial<ChildDetails>;
    problems: Array<FamilyProblem>;
} {
    const checks = new Checks();
    const input = asFields(changes);
    const has = (section: keyof ChildDetails) => input[section] !== undefined;
    const optional = { isRequired: false };

    const checked: Partial<ChildDetails> = {};
    if (has('basics')) {
        const fields = asFields(input['basics']);
        checked.basics = {
            firstName: checks.text(fields, 'firstName', 'basics'),
            lastName: checks.text(fields, 'lastName', 'basics'),
            birthDate: checks.pastDay(fields, 'birthDate', 'basics'),
        };
    }
    if (has('about')) {
        const fields = asFields(input['about']);
        checked.about = {
            pronouns: checks.text(fields, 'pronouns', 'about'),
            school: checks.text(fields, 'school', 'about'),
            tshirtSize: checks.oneOf(
                fields,
                'tshirtSize',
                'about',
                TSHIRT_SIZES
            ),
            email: checks.email(fields, 'email', 'about', optional),
            phone: checks.phone(fields, 'phone', 'about', optional),
            notes: checks.note(fields, 'notes', 'about'),
        };
    }
    if (has('livesWith')) {
        checked.livesWith = checks.list(
            input['livesWith'],
            'livesWith',
            0,
            (fields, path) => ({
                name: checks.text(fields, 'name', path),
                lives: checks.yesOrNo(fields, 'lives', path),
            })
        );
    }
    if (has('health')) {
        const fields = asFields(input['health']);
        checked.health = {
            hasLifeThreateningAllergy: checks.yesOrNo(
                fields,
                'hasLifeThreateningAllergy',
                'health'
            ),
            allergies: checks.note(fields, 'allergies', 'health'),
            medications: checks.list(
                fields['medications'],
                'health.medications',
                0,
                (medication, path) => ({
                    name: checks.text(medication, 'name', path),
                    dosage: checks.text(medication, 'dosage', path),
                    doctor: checks.text(medication, 'doctor', path),
                }),
                ['medication', 'medications']
            ),
            mayGiveMedication: checks.yesOrNo(
                fields,
                'mayGiveMedication',
                'health'
            ),
            heightFeet: checks.number(fields, 'heightFeet', 'health', [1, 8]),
            heightInches: checks.number(
                fields,
                'heightInches',
                'health',
                [0, 11.9]
            ),
            weightPounds: checks.number(
                fields,
                'weightPounds',
                'health',
                [10, 600]
            ),
            medicalNotes: checks.note(fields, 'medicalNotes', 'health'),
        };
    }
    if (has('outdoors')) {
        const fields = asFields(input['outdoors']);
        checked.outdoors = {
            sunscreen: checks.yesOrNo(fields, 'sunscreen', 'outdoors'),
            naturalBugSpray: checks.yesOrNo(
                fields,
                'naturalBugSpray',
                'outdoors'
            ),
            deetBugSpray: checks.yesOrNo(fields, 'deetBugSpray', 'outdoors'),
            photos: checks.oneOf(
                fields,
                'photos',
                'outdoors',
                PHOTO_PERMISSIONS
            ),
        };
    }
    return { changes: checked, problems: checks.problems };
}
