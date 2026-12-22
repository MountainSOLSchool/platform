import type {
    ChildAnswers,
    ChildDetails,
    ChildSection,
    Family,
    PhotoPermission,
    StudentDbEntry,
} from '@sol/student/domain';
import { TSHIRT_SIZES } from '@sol/student/domain';
import {
    isSameText,
    StoredStudent,
    toGuardianContact,
} from './family-sections';

type Guardians = Family['guardians'];

/**
 * What the current enrollment writes. It's typed as a boolean, but these words
 * are what's on file, and what that page needs back.
 */
type StoredAuthorization = boolean | 'Yes' | 'No' | undefined;

/** A child's record as the parent sees it. Blank answers are left out. */
export function readChild(
    student: StoredStudent,
    familyGuardians: Guardians | undefined
): ChildAnswers {
    const authorization =
        student.authorized_to_administer_meds as StoredAuthorization;
    return withoutBlanks({
        basics: {
            firstName: student.first_name,
            lastName: student.last_name,
            birthDate: toDay(student.birth_date),
        },
        about: {
            pronouns: student.pronouns,
            school: student.school,
            tshirtSize: TSHIRT_SIZES.find(
                (size) => size === student.tshirt_size
            ),
            email: student.student_email,
            phone: student.student_phone,
            notes: student.parent_notes,
        },
        livesWith: student.guardians?.length
            ? student.guardians.map((guardian) => ({
                  name: guardian.first_name ?? '',
                  lives: guardian.resides_with_student ?? undefined,
              }))
            : describeLivesWith(undefined, familyGuardians),
        health: {
            hasLifeThreateningAllergy: student.has_life_threatening_allergies,
            allergies: student.allergies,
            medications: student.medications?.map(
                ({ name, dosage, doctor }) => ({
                    name: name ?? '',
                    dosage: dosage ?? '',
                    doctor: doctor ?? '',
                })
            ),
            mayGiveMedication:
                authorization === 'Yes' || authorization === true
                    ? true
                    : authorization === 'No' || authorization === false
                      ? false
                      : undefined,
            heightFeet: student.heightFeet,
            heightInches: student.heightInches,
            weightPounds: student.weightPounds,
            medicalNotes: student.medical_notes,
        },
        outdoors: {
            sunscreen: student.ok_sunscreen,
            naturalBugSpray: student.ok_natural_bugspray,
            deetBugSpray: student.ok_deet_bugspray,
            photos: readPhotos(student),
        },
    });
}

/** The fields to change on a child's record. */
export function writeChild(
    { basics, about, livesWith, health, outdoors }: Partial<ChildDetails>,
    student: StoredStudent,
    familyGuardians: Guardians | undefined
): Partial<StudentDbEntry> {
    return {
        ...(basics && {
            first_name: basics.firstName,
            last_name: basics.lastName,
            // Unchanged days keep their stored time, so nothing else shifts.
            ...(toDay(student.birth_date) !== basics.birthDate && {
                birth_date: toStoredDay(basics.birthDate),
            }),
        }),
        ...(about && {
            pronouns: about.pronouns,
            school: about.school,
            tshirt_size: about.tshirtSize,
            student_email: about.email,
            student_phone: about.phone,
            parent_notes: about.notes,
        }),
        ...(livesWith && {
            guardians: (student.guardians?.length
                ? student.guardians
                : (familyGuardians ?? []).map(toGuardianContact)
            ).map((guardian) => {
                const answer = livesWith.find(({ name }) =>
                    isSameText(name, guardian.first_name)
                );
                return answer
                    ? { ...guardian, resides_with_student: answer.lives }
                    : guardian;
            }),
        }),
        ...(health && {
            has_life_threatening_allergies: health.hasLifeThreateningAllergy,
            allergies: health.allergies,
            medications: health.medications,
            authorized_to_administer_meds: (health.mayGiveMedication
                ? 'Yes'
                : 'No') as unknown as boolean,
            heightFeet: health.heightFeet,
            heightInches: health.heightInches,
            weightPounds: health.weightPounds,
            medical_notes: health.medicalNotes,
        }),
        ...(outdoors && {
            ok_sunscreen: outdoors.sunscreen,
            ok_natural_bugspray: outdoors.naturalBugSpray,
            ok_deet_bugspray: outdoors.deetBugSpray,
            ok_to_photograph: outdoors.photos !== 'no',
            ok_use_name_photographs: outdoors.photos === 'yes',
        }),
    };
}

/** Every guardian, with the answer about each where there is one. */
export function describeLivesWith(
    answers: ChildAnswers['livesWith'],
    guardians: Guardians | undefined
): ChildAnswers['livesWith'] {
    return guardians?.map(({ name }) => ({
        name,
        lives: answers?.find((answer) => isSameText(answer.name, name))?.lives,
    }));
}

function readPhotos({
    ok_to_photograph,
    ok_use_name_photographs,
}: StoredStudent): PhotoPermission | undefined {
    if (typeof ok_to_photograph !== 'boolean') return undefined;
    if (!ok_to_photograph) return 'no';
    return ok_use_name_photographs ? 'yes' : 'yesNoName';
}

const easternDay = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

/**
 * The current enrollment stores midnight on the parent's own clock, so the day
 * has to be read on a clock in the US.
 */
export function toDay(stored: unknown): string | undefined {
    if (typeof stored !== 'string' || !stored) return undefined;
    const [, plainDay] =
        stored.match(/^(\d{4}-\d{2}-\d{2})(?:T00:00:00(?:\.000)?Z)?$/) ?? [];
    if (plainDay) return plainDay;
    const date = new Date(stored);
    return isNaN(date.getTime()) ? undefined : easternDay.format(date);
}

/** Midday, so it's the same day on every clock in the US. */
const toStoredDay = (day: string): string => `${day}T12:00:00.000Z`;

/** Drops answers never given, and sections with none. */
function withoutBlanks(answers: {
    [S in ChildSection]?: unknown;
}): ChildAnswers {
    return Object.fromEntries(
        Object.entries(answers).flatMap(([section, fields]) => {
            if (!fields || Array.isArray(fields)) {
                return fields ? [[section, fields]] : [];
            }
            const given = Object.entries(fields).filter(
                ([, value]) =>
                    value !== undefined && value !== null && value !== ''
            );
            return given.length > 0
                ? [[section, Object.fromEntries(given)]]
                : [];
        })
    ) as ChildAnswers;
}
